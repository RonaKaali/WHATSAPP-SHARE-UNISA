import "server-only";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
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

export const JOB_HANDLERS: Record<string, JobHandler> = {
  process_webhook_event: processWebhookEvent,
  sync_templates: syncTemplatesJob,
};
