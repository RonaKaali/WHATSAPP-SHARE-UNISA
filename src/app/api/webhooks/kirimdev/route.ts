import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { isBodyTooLarge, MAX_WEBHOOK_BODY_BYTES } from "@/domain/webhook-limit";
import { readTextLimited } from "@/lib/read-body-limited";
import { handleKirimWebhook, webhookSecretsFromEnv } from "@/server/webhooks/kirimdev";

export const runtime = "nodejs";

/** Webhook Kirimdev (`message.received`, `message.status`). Body mentah dibutuhkan untuk tanda tangan. */
export async function POST(request: Request) {
  const tooLarge = () => {
    console.warn("webhook kirimdev ditolak: payload_too_large");
    return Response.json({ error: "payload_too_large" }, { status: 413 });
  };
  if (isBodyTooLarge(request.headers.get("content-length"))) return tooLarge();
  // Dibaca bertahap: tanpa Content-Length pun, berhenti begitu melewati batas.
  const rawBody = await readTextLimited(request, MAX_WEBHOOK_BODY_BYTES);
  if (rawBody === null) return tooLarge();
  const result = await handleKirimWebhook(
    { rawBody, headers: request.headers },
    { db: createAdminClient(), clock: systemClock, secrets: webhookSecretsFromEnv() },
  );
  return Response.json(result.body, { status: result.status });
}
