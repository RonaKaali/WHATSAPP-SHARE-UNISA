import "server-only";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import type { KirimdevClient } from "@/server/adapters/kirimdev";
import { deliverOutboundMessage } from "@/server/inbox/send";
import { syncTemplates } from "@/server/templates/sync";
import { sendCampaignBatch } from "@/server/campaigns/send";
import { openRouterFromEnv } from "@/server/adapters/openrouter-http";
import type { OpenRouterClient } from "@/server/adapters/openrouter";
import { handoverAfterFailure, runAutoReply } from "@/server/ai/auto-reply";
import { processWebhookEvent } from "./process-webhook-event";
import { RetryLater, type JobHandler } from "./runner";

/** Job `sync_templates` (dijadwalkan tiap jam oleh Supabase Cron). Tanpa API key Kirimdev: dilewati. */
export const syncTemplatesJob: JobHandler = async (_job, { db, clock }) => {
  const kirimdev = kirimdevFromEnv();
  if (!kirimdev) return;
  const result = await syncTemplates({ db, kirimdev, clock });
  if (result.ok || result.code === "no_account") return;
  if (result.retryAfterSeconds) throw new RetryLater(result.message, result.retryAfterSeconds);
  throw new Error(result.message);
};

/**
 * Job `send_message`: mengirim ulang pesan staf yang gagal sementara (429, 5xx, jaringan) dengan
 * Idempotency-Key yang sama. Percobaan terakhir yang masih gagal menandai pesan `failed`.
 */
export function sendMessageJob(kirimdevFactory: () => KirimdevClient | null = kirimdevFromEnv): JobHandler {
  return async (job, { db, clock }) => {
    const messageId = (job.payload as { message_id?: unknown } | null)?.message_id;
    if (typeof messageId !== "string") throw new Error("Job tanpa message_id.");
    const outcome = await deliverOutboundMessage({ db, kirimdev: kirimdevFactory(), clock, messageId, scheduleRetry: false });
    if (outcome.status !== "retrying") return;
    if (job.attempts >= job.max_attempts) {
      await db.schema("pesan").from("messages").update({ status: "failed" }).eq("id", messageId).eq("status", "pending");
      return;
    }
    throw new RetryLater("Kirimdev belum menerima pesan; dicoba lagi.", outcome.retryAfterSeconds ?? 30);
  };
}

/** Job `start_campaign`: jadwal Kampanye tiba (dibuat oleh kampanye.start_campaign). */
export const startCampaignJob: JobHandler = async (job, { db, clock }) => {
  const campaignId = (job.payload as { campaign_id?: unknown } | null)?.campaign_id;
  if (typeof campaignId !== "string") throw new Error("Job tanpa campaign_id.");
  const { error } = await db.schema("kampanye").rpc("begin_scheduled_campaign", { p_campaign_id: campaignId, p_now: clock.now().toISOString() });
  if (error) throw new Error(`Kampanye terjadwal gagal dimulai: ${error.message}`);
};

/**
 * Job `send_campaign_batch` (satu per Kampanye): mengirim per batch dan meminta dijalankan lagi sampai
 * Kampanye selesai, dijeda, atau dibatalkan. Jumlah pembatasan laju beruntun disimpan di payload.
 */
export function sendCampaignBatchJob(kirimdevFactory: () => KirimdevClient | null = kirimdevFromEnv, random: () => number = Math.random): JobHandler {
  return async (job, { db, clock }) => {
    const payload = (job.payload ?? {}) as { campaign_id?: unknown; throttles?: unknown };
    if (typeof payload.campaign_id !== "string") throw new Error("Job tanpa campaign_id.");
    const outcome = await sendCampaignBatch({
      db,
      kirimdev: kirimdevFactory(),
      clock,
      random,
      campaignId: payload.campaign_id,
      consecutiveThrottles: typeof payload.throttles === "number" ? payload.throttles : 0,
    });
    if (outcome.againInSeconds === null) return;
    return { againInSeconds: outcome.againInSeconds, payload: { campaign_id: payload.campaign_id, throttles: outcome.consecutiveThrottles } };
  };
}

/**
 * Job `ai_reply` (satu aktif per Percakapan, dijadwalkan pesan.schedule_ai_reply dengan debounce): satu giliran
 * Balasan AI Otomatis. Error tak terduga diulang; di percobaan terakhir Percakapan dialihkan ke staf.
 */
export function aiReplyJob(
  openrouterFactory: () => OpenRouterClient | null = openRouterFromEnv,
  kirimdevFactory: () => KirimdevClient | null = kirimdevFromEnv,
): JobHandler {
  return async (job, { db, clock }) => {
    const conversationId = (job.payload as { conversation_id?: unknown } | null)?.conversation_id;
    if (typeof conversationId !== "string") throw new Error("Job tanpa conversation_id.");
    const deps = { db, clock, openrouter: openrouterFactory(), kirimdev: kirimdevFactory(), conversationId };
    try {
      const outcome = await runAutoReply(deps);
      if (outcome.status !== "skipped" && outcome.againInSeconds !== null) return { againInSeconds: outcome.againInSeconds };
    } catch (e) {
      if (job.attempts < job.max_attempts) throw e;
      await handoverAfterFailure(deps);
    }
  };
}

export const JOB_HANDLERS: Record<string, JobHandler> = {
  process_webhook_event: processWebhookEvent,
  sync_templates: syncTemplatesJob,
  send_message: sendMessageJob(),
  start_campaign: startCampaignJob,
  send_campaign_batch: sendCampaignBatchJob(),
  ai_reply: aiReplyJob(),
};
