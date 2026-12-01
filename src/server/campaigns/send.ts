import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient } from "@/server/adapters/kirimdev";
import type { SystemDb } from "@/server/system-db";
import { classifySendFailure } from "@/domain/campaign-send";
import { fillTemplate } from "@/domain/templates";

/** Penerima per batch. Batas laju sebenarnya dijaga token bucket di database. */
export const CAMPAIGN_BATCH_SIZE = 10;
/** Penerima `queued` yang tertinggal (runner berhenti di tengah batch) diambil lagi setelah 5 menit (lihat claim_recipients). */
const STALE_QUEUE_MS = 5 * 60_000;
const STALE_QUEUE_WAIT_SECONDS = 60;
const ACCOUNT_NOT_CONFIGURED = "API key Kirimdev belum dipasang.";

export type BatchOutcome = {
  /** null: job selesai (Kampanye selesai, dijeda, atau tidak berjalan). Angka: jalankan lagi setelah sekian detik. */
  againInSeconds: number | null;
  consecutiveThrottles: number;
  sent: number;
  failed: number;
};

/**
 * Satu batch pengiriman Kampanye: ambil token laju, ambil penerima, kirim Template dengan Idempotency-Key
 * milik penerima, lalu catat hasilnya. Penerima yang sudah diambil tetapi belum dikirim dikembalikan ke
 * antrian bila harus menunggu atau Kampanye dijeda.
 */
export async function sendCampaignBatch(deps: {
  db: SystemDb;
  kirimdev: KirimdevClient | null;
  clock: Clock;
  random?: () => number;
  campaignId: string;
  consecutiveThrottles?: number;
  /** Hanya untuk test: laju per menit tanpa mengubah pengaturan di database. */
  ratePerMinute?: number;
}): Promise<BatchOutcome> {
  const { db, kirimdev, clock, campaignId } = deps;
  const random = deps.random ?? Math.random;
  let throttles = deps.consecutiveThrottles ?? 0;
  const outcome = (againInSeconds: number | null, sent = 0, failed = 0): BatchOutcome => ({ againInSeconds, consecutiveThrottles: throttles, sent, failed });
  const rpcOrThrow = async (p: PromiseLike<{ error: { message: string } | null }>, what: string) => {
    const { error } = await p;
    if (error) throw new Error(`${what}: ${error.message}`);
  };
  const pause = (reason: string) => rpcOrThrow(db.schema("kampanye").rpc("pause_campaign_system", { p_campaign_id: campaignId, p_reason: reason }), "Kampanye gagal dijeda");

  const { data: campaign, error: campaignError } = await db.schema("kampanye").from("campaigns").select("id, status, template_id").eq("id", campaignId).maybeSingle();
  if (campaignError) throw new Error(`Kampanye gagal dimuat: ${campaignError.message}`);
  if (!campaign || campaign.status !== "running" || !campaign.template_id) return outcome(null);

  const { data: template, error: templateError } = await db
    .schema("pesan")
    .from("templates")
    .select("name, language, body_text, whatsapp_account_id, whatsapp_accounts!inner(phone_number_id)")
    .eq("id", campaign.template_id)
    .single();
  if (templateError) throw new Error(`Template gagal dimuat: ${templateError.message}`);

  if (!kirimdev) {
    await pause(ACCOUNT_NOT_CONFIGURED);
    return outcome(null);
  }

  // Yang masih harus dikirim: `pending`, ditambah `queued` yang tertinggal.
  const staleBefore = new Date(clock.now().getTime() - STALE_QUEUE_MS).toISOString();
  const { count: pending, error: countError } = await db
    .schema("kampanye")
    .from("campaign_recipients")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .or(`status.eq.pending,and(status.eq.queued,queued_at.lt.${staleBefore})`);
  if (countError) throw new Error(`Penerima gagal dihitung: ${countError.message}`);
  if (!pending) {
    const { data: finished, error } = await db.schema("kampanye").rpc("finish_campaign_if_done", { p_campaign_id: campaignId, p_now: clock.now().toISOString() });
    if (error) throw new Error(`Kampanye gagal diselesaikan: ${error.message}`);
    // Masih ada penerima `queued` dari runner yang berhenti di tengah: tunggu sampai bisa diambil lagi.
    return outcome(finished ? null : STALE_QUEUE_WAIT_SECONDS);
  }

  let rate = deps.ratePerMinute;
  if (rate === undefined) {
    const { data: settings } = await db.schema("sistem").from("ai_settings").select("send_rate_per_minute").maybeSingle();
    rate = settings?.send_rate_per_minute ?? 60;
  }
  const { data: tokens, error: tokenError } = await db.schema("sistem").rpc("take_send_tokens", {
    p_account_id: template.whatsapp_account_id,
    p_wanted: Math.min(CAMPAIGN_BATCH_SIZE, pending),
    p_rate_per_minute: rate,
    p_now: clock.now().toISOString(),
  });
  if (tokenError) throw new Error(`Token laju gagal diambil: ${tokenError.message}`);
  const { granted, wait_seconds } = tokens as { granted: number; wait_seconds: number };
  if (granted <= 0) return outcome(Math.max(wait_seconds, 1));

  const { data: claimed, error: claimError } = await db
    .schema("kampanye")
    .rpc("claim_recipients", { p_campaign_id: campaignId, p_limit: granted, p_now: clock.now().toISOString() });
  if (claimError) throw new Error(`Penerima gagal diambil: ${claimError.message}`);
  const rows = claimed ?? [];
  if (rows.length === 0) return outcome(0);

  const release = (from: number) =>
    from < rows.length
      ? rpcOrThrow(db.schema("kampanye").rpc("release_recipients", { p_recipient_ids: rows.slice(from).map((r) => r.recipient_id) }), "Penerima gagal dikembalikan")
      : Promise.resolve();

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const params = Array.isArray(r.params) ? r.params.map(String) : [];
    const result = await kirimdev.sendMessage(
      template.whatsapp_accounts.phone_number_id,
      { type: "template", to: r.phone_e164, templateName: template.name, language: template.language, bodyParameters: params },
      r.idempotency_key,
    );
    if (result.ok) {
      await rpcOrThrow(
        db.schema("kampanye").rpc("record_recipient_sent", {
          p_recipient_id: r.recipient_id,
          p_provider_id: result.providerId,
          p_wamid: result.wamid,
          p_body: fillTemplate(template.body_text, params),
          p_now: clock.now().toISOString(),
        }),
        "Hasil kirim gagal disimpan",
      );
      throttles = 0;
      sent++;
      continue;
    }

    const decision = classifySendFailure(result, { consecutiveThrottles: throttles, random });
    if (decision.kind === "wait") {
      await release(i);
      if (decision.reason === "throttled") throttles++;
      return outcome(decision.seconds, sent, failed);
    }
    if (decision.kind === "pause") {
      await release(i);
      await pause(decision.reason);
      return outcome(null, sent, failed);
    }
    await rpcOrThrow(
      db.schema("kampanye").rpc("record_recipient_failed", {
        p_recipient_id: r.recipient_id,
        p_code: result.code,
        p_message: result.message,
        p_retryable: decision.retryable,
        p_opt_out: decision.optOut,
        p_now: clock.now().toISOString(),
      }),
      "Gagal kirim tidak tersimpan",
    );
    failed++;
    if (decision.pauseReason) {
      await release(i + 1);
      await pause(decision.pauseReason);
      return outcome(null, sent, failed);
    }
  }
  // Batch berikutnya langsung bisa diambil; token bucket yang menentukan kapan benar-benar terkirim.
  return outcome(0, sent, failed);
}
