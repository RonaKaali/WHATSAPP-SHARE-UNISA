import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { isBodyTooLarge } from "@/domain/webhook-limit";
import { handleKirimWebhook, webhookSecretsFromEnv } from "@/server/webhooks/kirimdev";

export const runtime = "nodejs";

/** Webhook Kirimdev (`message.received`, `message.status`). Body mentah dibutuhkan untuk tanda tangan. */
export async function POST(request: Request) {
  if (isBodyTooLarge(request.headers.get("content-length"))) return Response.json({ error: "payload_too_large" }, { status: 413 });
  const rawBody = await request.text();
  if (isBodyTooLarge(null, Buffer.byteLength(rawBody))) return Response.json({ error: "payload_too_large" }, { status: 413 });
  const result = await handleKirimWebhook(
    { rawBody, headers: request.headers },
    { db: createAdminClient(), clock: systemClock, secrets: webhookSecretsFromEnv() },
  );
  return Response.json(result.body, { status: result.status });
}
