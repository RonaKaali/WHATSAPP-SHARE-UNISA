import type { CreateTemplateResult, KirimdevClient, KirimdevFailure, ListTemplatesResult, NewTemplate, OutgoingMessage, RemoteTemplate, SendResult } from "./kirimdev";
import { NON_RETRYABLE_SEND_CODES } from "@/domain/message-status";

export const KIRIMDEV_BASE_URL = "https://api.kirimdev.com/v1";
const PAGE_LIMIT = 100;
const MAX_PAGES = 50;
const DEFAULT_RETRY_AFTER_SECONDS = 60;
const TIMEOUT_MS = 15_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Implementasi sungguhan adaptor Kirimdev (https://api.kirimdev.com/v1/openapi.json).
 * Hanya dipakai di server; API key tidak pernah sampai ke browser.
 */
export class HttpKirimdevClient implements KirimdevClient {
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;
  private readonly baseUrl: string;

  constructor(opts: { apiKey: string; fetchFn?: typeof fetch; baseUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.baseUrl = opts.baseUrl ?? KIRIMDEV_BASE_URL;
  }

  private async request(
    path: string,
    opts: { query?: Record<string, string>; method?: "GET" | "POST"; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<{ ok: true; body: Obj } | KirimdevFailure> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
    let response: Response;
    try {
      response = await this.fetchFn(opts.method === "POST" ? url.toString() : url, {
        method: opts.method ?? "GET",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          accept: "application/json",
          ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
          ...opts.headers,
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (e) {
      return { ok: false, code: "network_error", message: e instanceof Error ? e.message : "Kirimdev tidak bisa dihubungi." };
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.ok && isObj(body)) return { ok: true, body };

    const error = isObj(body) && isObj(body.error) ? body.error : null;
    const failure: KirimdevFailure = {
      ok: false,
      code: typeof error?.code === "string" ? error.code : `http_${response.status}`,
      message: typeof error?.message === "string" ? error.message : `Kirimdev membalas HTTP ${response.status}.`,
      status: response.status,
    };
    if (response.status === 429) {
      const header = Number(response.headers.get("retry-after"));
      failure.retryAfterSeconds = Number.isFinite(header) && header > 0 ? Math.ceil(header) : DEFAULT_RETRY_AFTER_SECONDS;
    }
    return failure;
  }

  async listTemplates(phoneNumberId: string): Promise<ListTemplatesResult> {
    const templates: RemoteTemplate[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const query: Record<string, string> = { status: "all", limit: String(PAGE_LIMIT) };
      if (cursor) query.cursor = cursor;
      const result = await this.request(`/${encodeURIComponent(phoneNumberId)}/templates`, { query });
      if (!result.ok) return result;
      const data = Array.isArray(result.body.data) ? result.body.data : [];
      for (const t of data) {
        if (!isObj(t) || typeof t.name !== "string" || typeof t.language !== "string") continue;
        templates.push({
          name: t.name,
          language: t.language,
          category: typeof t.category === "string" ? t.category : null,
          status: typeof t.status === "string" ? t.status : "pending",
          components: t.components ?? null,
          content: t.content,
        });
      }
      const next = typeof result.body.next_cursor === "string" ? result.body.next_cursor : null;
      if (!result.body.has_more || !next) return { ok: true, templates };
      if (next === cursor) return { ok: false, code: "pagination_error", message: "Kirimdev mengembalikan cursor yang sama." };
      cursor = next;
    }
    return { ok: false, code: "pagination_error", message: `Lebih dari ${MAX_PAGES} halaman Template.` };
  }

  /** Ajukan Template ke Meta. 409 `template_already_exists` → sudah pernah diajukan, bukan kegagalan. */
  async createTemplate(phoneNumberId: string, template: NewTemplate): Promise<CreateTemplateResult> {
    const result = await this.request(`/${encodeURIComponent(phoneNumberId)}/templates`, { method: "POST", body: template });
    if (!result.ok) {
      if (result.status === 409 && result.code === "template_already_exists") return { ok: true, status: "pending", alreadyExists: true };
      return result;
    }
    const data = isObj(result.body.data) ? result.body.data : result.body;
    return { ok: true, status: typeof data.status === "string" ? data.status : "pending", alreadyExists: false };
  }

  /**
   * Mengirim satu pesan. Idempotency-Key dibuat dan disimpan pemanggil sebelum memanggil ini, sehingga
   * mengirim ulang dengan kunci yang sama tidak menghasilkan pesan ganda.
   */
  async sendMessage(phoneNumberId: string, message: OutgoingMessage, idempotencyKey: string): Promise<SendResult> {
    const to = message.to.replace(/^\+/, "");
    const body =
      message.type === "text"
        ? { messaging_product: "whatsapp", to, type: "text", text: { body: message.body } }
        : {
            messaging_product: "whatsapp",
            to,
            type: "template",
            template: {
              name: message.templateName,
              language: { code: message.language },
              ...(message.bodyParameters.length > 0
                ? { components: [{ type: "body", parameters: message.bodyParameters.map((text) => ({ type: "text", text })) }] }
                : {}),
            },
          };
    const result = await this.request(`/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      body,
      headers: { "idempotency-key": idempotencyKey },
    });
    if (!result.ok) {
      const retryable = result.code === "network_error" || result.status === 429 || (result.status ?? 0) >= 500 || result.code === "idempotency_in_progress";
      return {
        ok: false,
        code: result.code,
        message: result.message,
        retryable,
        ...(result.status ? { status: result.status } : {}),
        ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
      };
    }
    const data = isObj(result.body.data) ? result.body.data : {};
    if (isObj(data.error) || data.status === "failed") {
      const error = isObj(data.error) ? data.error : {};
      const code = typeof error.code === "string" ? error.code : "send_failed";
      return {
        ok: false,
        code,
        message: typeof error.message === "string" ? error.message : "Pesan ditolak.",
        retryable: !NON_RETRYABLE_SEND_CODES.has(code) && /rate_limited|upstream_error/.test(code),
      };
    }
    // ADR 0006: `data.id` = ID Kirimdev (msg_…); `message_id` dipakai sebagai wamid hanya bila memang wamid.
    const wamid = [data.message_id, data.wamid].find((v): v is string => typeof v === "string" && v.startsWith("wamid.")) ?? null;
    const providerId = typeof data.id === "string" && data.id !== "" ? data.id : null;
    return { ok: true, wamid, providerId };
  }
}

/** Klien dari environment; null bila KIRIMDEV_API_KEY belum diatur (menunggu dari atasan). */
export function kirimdevFromEnv(): HttpKirimdevClient | null {
  const apiKey = process.env.KIRIMDEV_API_KEY?.trim();
  // KIRIMDEV_BASE_URL hanya untuk uji lokal dengan server tiruan; produksi memakai URL resmi.
  const baseUrl = process.env.KIRIMDEV_BASE_URL?.trim() || undefined;
  return apiKey ? new HttpKirimdevClient({ apiKey, baseUrl }) : null;
}
