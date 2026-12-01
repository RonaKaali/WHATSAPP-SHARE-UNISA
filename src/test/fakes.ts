import { createHmac } from "node:crypto";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient, KirimdevFailure, ListTemplatesResult, OutgoingMessage, RemoteTemplate, SendResult } from "@/server/adapters/kirimdev";
import type { ChatMessage, CompletionResult, OpenRouterClient } from "@/server/adapters/openrouter";

/** Jam palsu: waktu hanya bergerak bila test memajukannya. */
export class FakeClock implements Clock {
  private current: Date;
  constructor(start: string | Date = "2026-11-28T02:00:00Z") {
    this.current = new Date(start);
  }
  now(): Date {
    return new Date(this.current);
  }
  set(to: string | Date): void {
    this.current = new Date(to);
  }
  advanceSeconds(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}

/** Kirimdev palsu: merekam pesan yang "dikirim" dan mengembalikan hasil yang diskenariokan. */
export class FakeKirimdev implements KirimdevClient {
  readonly sent: { phoneNumberId: string; message: OutgoingMessage; idempotencyKey: string }[] = [];
  private scripted: SendResult[] = [];
  private seq = 0;
  templates: RemoteTemplate[] = [];

  /** Hasil berikutnya untuk sendMessage, urut. Bila kosong: sukses dengan wamid baru. */
  willReturn(...results: SendResult[]): this {
    this.scripted.push(...results);
    return this;
  }

  async sendMessage(phoneNumberId: string, message: OutgoingMessage, idempotencyKey: string): Promise<SendResult> {
    this.sent.push({ phoneNumberId, message, idempotencyKey });
    const n = ++this.seq;
    const tag = crypto.randomUUID().slice(0, 8);
    return this.scripted.shift() ?? { ok: true, wamid: `wamid.fake.${n}.${tag}`, providerId: `msg_fake_${n}_${tag}` };
  }

  /** Bila diisi, listTemplates gagal dengan error ini (mis. API key salah). */
  templatesFailure: KirimdevFailure | null = null;
  readonly listCalls: string[] = [];

  async listTemplates(phoneNumberId: string): Promise<ListTemplatesResult> {
    this.listCalls.push(phoneNumberId);
    return this.templatesFailure ?? { ok: true, templates: this.templates };
  }
}

/** OpenRouter palsu: mengembalikan balasan yang diskenariokan dan merekam permintaan. */
export class FakeOpenRouter implements OpenRouterClient {
  readonly requests: { model: string; messages: readonly ChatMessage[] }[] = [];
  private scripted: CompletionResult[] = [];

  willReturn(...results: CompletionResult[]): this {
    this.scripted.push(...results);
    return this;
  }

  async complete(input: { model: string; messages: readonly ChatMessage[] }): Promise<CompletionResult> {
    this.requests.push({ model: input.model, messages: input.messages });
    const next = this.scripted.shift();
    if (!next) throw new Error("FakeOpenRouter: tidak ada hasil yang diskenariokan untuk panggilan ini");
    return next;
  }
}

/**
 * Permintaan webhook Kirimdev bertanda tangan valid (seperti dikirim Kirimdev), untuk test pintu masuk webhook.
 * Lihat https://docs.kirimdev.com/webhooks/payloads/ untuk header.
 */
export function signedKirimWebhook(opts: {
  body: unknown;
  secret: string;
  nowSeconds: number;
  event?: string;
  eventId?: string;
  source?: "meta" | "kirim";
}): { rawBody: string; headers: Headers } {
  const rawBody = JSON.stringify(opts.body);
  const signature = createHmac("sha256", opts.secret).update(`${opts.nowSeconds}.${rawBody}`).digest("hex");
  const headers = new Headers({
    "x-kirim-signature": `t=${opts.nowSeconds},v1=${signature}`,
    "x-kirim-event": opts.event ?? "message.received",
    "x-kirim-event-id": opts.eventId ?? `wamid.uji.${crypto.randomUUID()}`,
    "x-kirim-source": opts.source ?? "meta",
  });
  return { rawBody, headers };
}
