import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { handleKirimWebhook, webhookSecretsFromEnv } from "@/server/webhooks/kirimdev";

export const runtime = "nodejs";

/** Webhook Kirimdev (`message.received`, `message.status`). Body mentah dibutuhkan untuk tanda tangan. */
export async function POST(request: Request) {
  const result = await handleKirimWebhook(
    { rawBody: await request.text(), headers: request.headers },
    { db: createAdminClient(), clock: systemClock, secrets: webhookSecretsFromEnv() },
  );
  return Response.json(result.body, { status: result.status });
}
