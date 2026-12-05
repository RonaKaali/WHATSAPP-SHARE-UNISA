import "server-only";
import { normalizeIndonesianMobile } from "@/domain/phone";
import { parseMessageReceived, parseMessageSent, parseMessageStatuses } from "@/domain/kirim-events";
import type { JobHandler } from "./runner";

type EventStatus = "processed" | "ignored" | "failed";

/**
 * Job `process_webhook_event`. Kesalahan permanen (payload rusak, nomor UNISA belum terdaftar) menandai
 * event tanpa diulang. Kesalahan sementara (database) dilempar agar job diulang; event ditandai `failed`
 * dengan error terakhir sampai berhasil.
 */
export const processWebhookEvent: JobHandler = async (job, { db, clock }) => {
  const eventId = (job.payload as { webhook_event_id?: unknown } | null)?.webhook_event_id;
  if (typeof eventId !== "number") throw new Error("Job tanpa webhook_event_id.");

  const { data: event, error } = await db.schema("sistem").from("webhook_events").select("id, event_type, payload, status").eq("id", eventId).maybeSingle();
  if (error) throw new Error(`Event gagal dimuat: ${error.message}`);
  if (!event || event.status === "processed" || event.status === "ignored") return;

  const finish = async (status: EventStatus, message: string | null) => {
    const { error: updateError } = await db
      .schema("sistem").from("webhook_events")
      .update({ status, error: message, processed_at: clock.now().toISOString() })
      .eq("id", event.id);
    if (updateError) throw new Error(`Status event gagal disimpan: ${updateError.message}`);
  };

  if (event.event_type === "message.status") {
    const updates = parseMessageStatuses(event.payload);
    if (updates.length === 0) return finish("failed", "Tidak ada status di dalam event.");
    let matched = 0;
    for (const u of updates) {
      const { data, error: statusError } = await db.schema("pesan").rpc("apply_message_status", { p_wamid: u.wamid, p_status: u.status, p_error_code: u.errorCode });
      if (statusError) throw new Error(`Status pesan gagal disimpan: ${statusError.message}`);
      if (data) matched++;
    }
    // Pesan Kampanye (fase berikutnya) atau pesan dari luar aplikasi: wamid tidak dikenal.
    return matched > 0 ? finish("processed", null) : finish("ignored", "wamid tidak dikenal.");
  }

  if (event.event_type === "message.sent") {
    const sent = parseMessageSent(event.payload);
    if (!sent) return finish("failed", "message.sent tanpa data.message.id atau data.message.provider_id.");
    const { data: matched, error: linkError } = await db.schema("pesan").rpc("link_provider_message", { p_provider_id: sent.providerId, p_wamid: sent.wamid });
    if (linkError) throw new Error(`ID pesan gagal dihubungkan: ${linkError.message}`);
    // Pesan yang dikirim dari luar aplikasi (mis. dashboard Kirimdev) tidak dikenal.
    return matched ? finish("processed", null) : finish("ignored", "ID pesan Kirimdev tidak dikenal.");
  }

  if (event.event_type !== "message.received") {
    return finish("ignored", `Belum diproses: ${event.event_type}`);
  }

  const parsed = parseMessageReceived(event.payload);
  if (!parsed.ok) return finish("failed", parsed.error);

  const skipped: string[] = [];
  for (const message of parsed.messages) {
    const phone = normalizeIndonesianMobile(message.from);
    if (!phone.ok) {
      skipped.push(`${message.wamid}: nomor ${message.from} bukan nomor seluler Indonesia`);
      continue;
    }
    const { data, error: ingestError } = await db.schema("pesan").rpc("ingest_inbound_message", {
      p_phone_number_id: message.phoneNumberId,
      p_phone_e164: phone.e164,
      p_profile_name: message.profileName,
      p_wamid: message.wamid,
      p_type: message.type,
      p_body: message.body,
      p_raw: { kirim_event_id: event.id },
      p_provider_timestamp: message.timestamp,
    });
    if (ingestError) {
      await db.schema("sistem").from("webhook_events").update({ status: "failed", error: ingestError.message.slice(0, 1000) }).eq("id", event.id);
      throw new Error(`Pesan gagal disimpan: ${ingestError.message}`);
    }
    const ingest = data as { status?: string; conversation_id?: string } | null;
    if (ingest?.status === "unknown_account") {
      return finish("ignored", `phone_number_id ${message.phoneNumberId} belum terdaftar di whatsapp_accounts.`);
    }
    // Balasan pertama ke Kampanye yang baru diterima Kontak (Atribusi Kampanye).
    if (ingest?.status === "stored" && ingest.conversation_id) {
      const { error: attributionError } = await db.schema("pesan").rpc("attribute_reply", { p_conversation_id: ingest.conversation_id, p_at: message.timestamp });
      if (attributionError) throw new Error(`Atribusi Kampanye gagal: ${attributionError.message}`);
    }
    // Kata Kunci Berhenti: dicek juga saat pesan duplikat, agar job yang diulang tetap menyelesaikannya.
    let isStopKeyword = false;
    if (message.type === "text") {
      const { data: stop, error: stopError } = await db.schema("pesan").rpc("apply_stop_keyword", { p_wamid: message.wamid });
      if (stopError) throw new Error(`Kata Kunci Berhenti gagal diproses: ${stopError.message}`);
      isStopKeyword = (stop as { status?: string } | null)?.status === "opted_out";
    }
    // Balasan AI Otomatis (Fase 12): dijadwalkan dengan debounce bila Percakapan Mode AI dan fitur menyala.
    if (!isStopKeyword && ingest?.conversation_id) {
      const { error: aiError } = await db.schema("pesan").rpc("schedule_ai_reply", { p_conversation_id: ingest.conversation_id, p_now: clock.now().toISOString() });
      if (aiError) throw new Error(`Balasan AI gagal dijadwalkan: ${aiError.message}`);
    }
  }
  if (skipped.length === parsed.messages.length) return finish("ignored", skipped.join("; "));
  return finish("processed", skipped.length > 0 ? skipped.join("; ") : null);
};
