import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { SystemDb } from "@/server/system-db";
import { verifyKirimSignature } from "@/domain/webhook-signature";
import { webhookDedupeKey } from "@/domain/kirim-events";

export type WebhookResponse = { status: number; body: Record<string, unknown> };

/**
 * Pintu masuk webhook Kirimdev. Hanya memverifikasi, menyimpan (sekali per event), dan menjadwalkan
 * pemrosesan; pekerjaan berat dilakukan job runner, agar selalu membalas jauh di bawah batas 10 detik.
 */
export async function handleKirimWebhook(
  request: { rawBody: string; headers: Headers },
  deps: { db: SystemDb; clock: Clock; secrets: readonly string[] },
): Promise<WebhookResponse> {
  if (deps.secrets.length === 0) return { status: 503, body: { error: "webhook_not_configured" } };

  const valid = verifyKirimSignature({
    rawBody: request.rawBody,
    header: request.headers.get("x-kirim-signature"),
    secrets: deps.secrets,
    nowSeconds: Math.floor(deps.clock.now().getTime() / 1000),
  });
  if (!valid) return { status: 401, body: { error: "invalid_signature" } };

  const eventType = request.headers.get("x-kirim-event")?.trim();
  const eventId = request.headers.get("x-kirim-event-id")?.trim();
  const source = request.headers.get("x-kirim-source")?.trim() === "kirim" ? "kirim" : "meta";
  if (!eventType || !eventId) return { status: 400, body: { error: "missing_event_headers" } };

  let payload: unknown;
  try {
    payload = JSON.parse(request.rawBody);
  } catch {
    return { status: 400, body: { error: "invalid_json" } };
  }

  const { data: isNew, error } = await deps.db.schema("sistem").rpc("record_webhook_event", {
    p_event_id: webhookDedupeKey(eventType, eventId, payload).slice(0, 500),
    p_event_type: eventType.slice(0, 100),
    p_source: source,
    p_payload: payload as never,
  });
  // 5xx membuat Kirimdev mengirim ulang event ini nanti.
  if (error) return { status: 500, body: { error: "store_failed" } };
  return { status: 200, body: { received: true, duplicate: isNew === false } };
}

/** Secret webhook dari environment: beberapa secret dipisah koma (untuk rotasi). */
export function webhookSecretsFromEnv(): string[] {
  return (process.env.KIRIMDEV_WEBHOOK_SECRETS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
