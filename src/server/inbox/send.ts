import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient, OutgoingMessage } from "@/server/adapters/kirimdev";
import type { SystemDb } from "@/server/system-db";

export type DeliveryOutcome = { status: "sent" } | { status: "failed"; code: string } | { status: "retrying"; retryAfterSeconds?: number } | { status: "skipped" };

const DEFAULT_RETRY_SECONDS = 30;

type Payload = { text?: unknown; template_name?: unknown; language?: unknown; params?: unknown };

/**
 * Mengirim satu pesan keluar yang sudah tersimpan `pending` (lihat queue_outbound_message) memakai
 * Idempotency-Key yang tersimpan. Gagal sementara → dijadwalkan ulang (job send_message) dengan kunci yang
 * sama; gagal permanen → `failed` dengan kode error, tanpa diulang otomatis.
 */
export async function deliverOutboundMessage(deps: {
  db: SystemDb;
  kirimdev: KirimdevClient | null;
  clock: Clock;
  messageId: string;
  /** false bila dipanggil dari job: job sendiri yang menjadwalkan ulang. */
  scheduleRetry?: boolean;
}): Promise<DeliveryOutcome> {
  const { db, kirimdev, clock, messageId } = deps;
  const { data: m, error } = await db
    .schema("pesan").from("messages")
    .select("id, status, type, body, outbound_payload, idempotency_key, conversations!inner(contact_id, whatsapp_accounts!inner(phone_number_id))")
    .eq("id", messageId)
    .maybeSingle();
  if (error) throw new Error(`Pesan gagal dimuat: ${error.message}`);
  if (!m || m.status !== "pending" || !m.idempotency_key) return { status: "skipped" };
  // Nomor Kontak ada di schema `kontak`.
  const { data: contact, error: contactError } = await db.schema("kontak").from("contacts").select("phone_e164").eq("id", m.conversations.contact_id).maybeSingle();
  if (contactError) throw new Error(`Kontak gagal dimuat: ${contactError.message}`);
  if (!contact) return { status: "skipped" };

  const save = async (fields: { status?: "sent" | "failed"; wamid?: string | null; provider_message_id?: string | null; error_code: string | null }) => {
    const { error: saveError } = await db.schema("pesan").from("messages").update(fields).eq("id", m.id).eq("status", "pending");
    if (saveError) throw new Error(`Hasil kirim gagal disimpan: ${saveError.message}`);
  };
  const fail = async (code: string): Promise<DeliveryOutcome> => {
    await save({ status: "failed", error_code: code });
    return { status: "failed", code };
  };
  if (!kirimdev) return fail("not_configured");

  const to = contact.phone_e164;
  const payload = (m.outbound_payload ?? {}) as Payload;
  let outgoing: OutgoingMessage;
  if (m.type === "template") {
    if (typeof payload.template_name !== "string" || typeof payload.language !== "string") return fail("invalid_payload");
    const params = Array.isArray(payload.params) ? payload.params.map(String) : [];
    outgoing = { type: "template", to, templateName: payload.template_name, language: payload.language, bodyParameters: params };
  } else {
    outgoing = { type: "text", to, body: typeof payload.text === "string" ? payload.text : (m.body ?? "") };
  }

  const result = await kirimdev.sendMessage(m.conversations.whatsapp_accounts.phone_number_id, outgoing, m.idempotency_key);
  if (result.ok) {
    await save({ status: "sent", wamid: result.wamid, provider_message_id: result.providerId, error_code: null });
    return { status: "sent" };
  }
  if (!result.retryable) return fail(result.code);

  await save({ error_code: result.code });
  if (deps.scheduleRetry !== false) {
    const runAt = new Date(clock.now().getTime() + (result.retryAfterSeconds ?? DEFAULT_RETRY_SECONDS) * 1000).toISOString();
    // dedupe_key: satu job aktif per pesan; bila sudah ada, insert ini diabaikan.
    await db.schema("sistem").from("jobs").insert({ type: "send_message", payload: { message_id: m.id }, run_at: runAt, dedupe_key: `send_message:${m.id}` });
  }
  return { status: "retrying", retryAfterSeconds: result.retryAfterSeconds };
}
