/** Batas integrasi dengan OpenRouter Chat Completions. */
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type CompletionResult =
  | { ok: true; content: string; model: string; promptTokens: number; completionTokens: number; cost: number | null }
  | { ok: false; status: number | null; message: string; retryable: boolean };

/** Hasil uji API key (halaman Integrasi). Angka dalam kredit OpenRouter (US$). */
export type KeyCheckResult =
  | { ok: true; usage: number | null; limitRemaining: number | null }
  | { ok: false; status: number | null; message: string };

export interface OpenRouterClient {
  complete(input: { model: string; messages: readonly ChatMessage[]; timeoutMs: number }): Promise<CompletionResult>;
  /** GET /key: memastikan API key diterima, tanpa memakai kredit. */
  checkKey(): Promise<KeyCheckResult>;
}
