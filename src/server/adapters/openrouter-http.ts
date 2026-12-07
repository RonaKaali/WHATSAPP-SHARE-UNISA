import type { ChatMessage, CompletionResult, KeyCheckResult, OpenRouterClient } from "./openrouter";

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const AI_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 2;
const MAX_RETRY_WAIT_MS = 10_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 408, 429, dan 5xx bisa dicoba lagi; 400/401/402/403 tidak (salah permintaan, key, saldo, atau diblokir). */
export function isRetryableStatus(status: number | null): boolean {
  return status === null || status === 408 || status === 429 || status >= 500;
}

const STATUS_MESSAGE: Record<number, string> = {
  400: "Permintaan ke OpenRouter ditolak (periksa nama model).",
  401: "API key OpenRouter ditolak.",
  402: "Saldo kredit OpenRouter habis.",
  403: "OpenRouter memblokir permintaan ini (moderasi).",
  408: "OpenRouter terlalu lama menjawab.",
  429: "OpenRouter sedang membatasi permintaan.",
  502: "Model AI sedang tidak tersedia.",
  503: "Tidak ada penyedia model AI yang tersedia.",
};

/**
 * Implementasi sungguhan adaptor OpenRouter Chat Completions (https://openrouter.ai/docs/api-reference).
 * Timeout per percobaan, 2 kali coba ulang untuk 408/429/5xx/timeout/jaringan. Token & biaya dari `usage`
 * (selalu dikirim OpenRouter; `cost` dalam kredit OpenRouter). Error bisa datang dengan HTTP 200, jadi isi
 * respons selalu diperiksa.
 */
export class HttpOpenRouterClient implements OpenRouterClient {
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;
  private readonly baseUrl: string;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly appUrl: string | undefined;

  constructor(opts: { apiKey: string; fetchFn?: typeof fetch; baseUrl?: string; sleep?: (ms: number) => Promise<void>; appUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.baseUrl = opts.baseUrl ?? OPENROUTER_BASE_URL;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.appUrl = opts.appUrl;
  }

  async complete(input: { model: string; messages: readonly ChatMessage[]; timeoutMs: number }): Promise<CompletionResult> {
    let last: CompletionResult = { ok: false, status: null, message: "OpenRouter tidak bisa dihubungi.", retryable: true };
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const { result, retryAfterMs } = await this.once(input);
      if (result.ok || !result.retryable) return result;
      last = result;
      if (attempt < MAX_RETRIES) await this.sleep(Math.min(retryAfterMs ?? 1000 * 2 ** attempt, MAX_RETRY_WAIT_MS));
    }
    return last;
  }

  async checkKey(): Promise<KeyCheckResult> {
    try {
      const res = await this.fetchFn(`${this.baseUrl}/key`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, status: res.status, message: STATUS_MESSAGE[res.status] ?? `OpenRouter menjawab HTTP ${res.status}.` };
      const data = isObj(body) && isObj(body.data) ? body.data : {};
      return { ok: true, usage: num(data.usage), limitRemaining: num(data.limit_remaining) };
    } catch {
      return { ok: false, status: null, message: "OpenRouter tidak bisa dihubungi." };
    }
  }

  private async once(input: { model: string; messages: readonly ChatMessage[]; timeoutMs: number }): Promise<{ result: CompletionResult; retryAfterMs?: number }> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
          ...(this.appUrl ? { "http-referer": this.appUrl } : {}),
          "x-title": "UNISA WhatsApp Hub",
        },
        body: JSON.stringify({ model: input.model, messages: input.messages, temperature: 0.3, max_tokens: 800 }),
        signal: AbortSignal.timeout(input.timeoutMs),
        cache: "no-store",
      });
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      return { result: { ok: false, status: null, message: timedOut ? "OpenRouter tidak menjawab dalam batas waktu." : "OpenRouter tidak bisa dihubungi.", retryable: true } };
    }

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const error = isObj(body) && isObj(body.error) ? body.error : null;
    const choice = isObj(body) && Array.isArray(body.choices) && isObj(body.choices[0]) ? body.choices[0] : null;
    const status = response.ok ? (error ? (num(error.code) ?? 502) : null) : response.status;

    if (status !== null || choice?.finish_reason === "error") {
      const code = status ?? 502;
      const header = Number(response.headers.get("retry-after"));
      return {
        result: {
          ok: false,
          status: code,
          message: STATUS_MESSAGE[code] ?? (typeof error?.message === "string" ? `OpenRouter: ${error.message.slice(0, 200)}` : `OpenRouter membalas HTTP ${code}.`),
          retryable: isRetryableStatus(code),
        },
        retryAfterMs: Number.isFinite(header) && header > 0 ? header * 1000 : undefined,
      };
    }

    const message = choice && isObj(choice.message) ? choice.message : null;
    const content = typeof message?.content === "string" ? message.content : null;
    if (content === null) return { result: { ok: false, status: 502, message: "OpenRouter tidak mengembalikan isi jawaban.", retryable: true } };
    const usage = isObj(body) && isObj(body.usage) ? body.usage : {};
    return {
      result: {
        ok: true,
        content,
        model: isObj(body) && typeof body.model === "string" ? body.model : input.model,
        promptTokens: Math.max(0, Math.round(num(usage.prompt_tokens) ?? 0)),
        completionTokens: Math.max(0, Math.round(num(usage.completion_tokens) ?? 0)),
        cost: num(usage.cost),
      },
    };
  }
}

/** Klien dari environment; null bila OPENROUTER_API_KEY belum diisi. */
export function openRouterFromEnv(): OpenRouterClient | null {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;
  // OPENROUTER_BASE_URL hanya untuk uji lokal dengan server tiruan; produksi memakai URL resmi.
  const baseUrl = process.env.OPENROUTER_BASE_URL?.trim() || undefined;
  return new HttpOpenRouterClient({ apiKey, baseUrl, appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || undefined });
}
