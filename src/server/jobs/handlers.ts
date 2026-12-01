import "server-only";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import type { KirimdevClient } from "@/server/adapters/kirimdev";
import { deliverOutboundMessage } from "@/server/inbox/send";
import { syncTemplates } from "@/server/templates/sync";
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

export const JOB_HANDLERS: Record<string, JobHandler> = {
  process_webhook_event: processWebhookEvent,
  sync_templates: syncTemplatesJob,
  send_message: sendMessageJob(),
};
