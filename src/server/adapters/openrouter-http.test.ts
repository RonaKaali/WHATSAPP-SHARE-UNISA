import { describe, expect, it } from "vitest";
import { HttpOpenRouterClient } from "./openrouter-http";

type Call = { url: string; init: RequestInit };
function stubFetch(responses: (() => Response | Promise<Response>)[]) {
  const calls: Call[] = [];
  const fetchFn = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("permintaan tak terduga");
    return next();
  };
  return { calls, fetchFn: fetchFn as typeof fetch };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const success = json({
  model: "openai/gpt-4o-mini",
  choices: [{ finish_reason: "stop", message: { role: "assistant", content: '{"reply":"Halo"}' } }],
  usage: { prompt_tokens: 812, completion_tokens: 64, total_tokens: 876, cost: 0.000143 },
});
const input = { model: "openai/gpt-4o-mini", messages: [{ role: "user" as const, content: "halo" }], timeoutMs: 20_000 };

function client(responses: (() => Response | Promise<Response>)[]) {
  const stub = stubFetch(responses);
  const waits: number[] = [];
  const c = new HttpOpenRouterClient({ apiKey: "sk-or-uji", fetchFn: stub.fetchFn, sleep: async (ms) => void waits.push(ms), appUrl: "https://whatsapp-share-unisa.vercel.app" });
  return { c, calls: stub.calls, waits };
}

describe("HttpOpenRouterClient", () => {
  it("permintaan: endpoint, Bearer key, model & pesan; hasil: isi, token, biaya dari usage", async () => {
    const { c, calls } = client([success]);
    const r = await c.complete(input);
    expect(r).toEqual({ ok: true, content: '{"reply":"Halo"}', model: "openai/gpt-4o-mini", promptTokens: 812, completionTokens: 64, cost: 0.000143 });
    expect(calls[0]!.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer sk-or-uji");
    expect(headers["http-referer"]).toBe("https://whatsapp-share-unisa.vercel.app");
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.model).toBe("openai/gpt-4o-mini");
    expect(body.messages).toEqual(input.messages);
    expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("429/5xx/timeout dicoba ulang 2 kali (Retry-After dipakai), lalu berhasil", async () => {
    const timeout = () => Promise.reject(Object.assign(new Error("aborted"), { name: "TimeoutError" }));
    const { c, calls, waits } = client([json({ error: { code: 429, message: "slow" } }, 429, { "retry-after": "3" }), timeout, success]);
    const r = await c.complete(input);
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([3000, 2000]);
  });

  it("gagal terus → 3 percobaan, hasil terakhir bisa dicoba lagi nanti", async () => {
    const down = json({ error: { code: 502, message: "down" } }, 502);
    const { c, calls } = client([down, down, down]);
    const r = await c.complete(input);
    expect(calls).toHaveLength(3);
    expect(r).toEqual({ ok: false, status: 502, message: "Model AI sedang tidak tersedia.", retryable: true });
  });

  it("401 dan 402 tidak dicoba ulang", async () => {
    for (const [status, message] of [[401, "API key OpenRouter ditolak."], [402, "Saldo kredit OpenRouter habis."]] as const) {
      const { c, calls } = client([json({ error: { code: status, message: "x" } }, status)]);
      expect(await c.complete(input)).toEqual({ ok: false, status, message, retryable: false });
      expect(calls).toHaveLength(1);
    }
  });

  it("error di dalam HTTP 200 tetap dianggap gagal", async () => {
    const { c, calls } = client([json({ error: { code: 503, message: "no provider" } }), json({ choices: [{ finish_reason: "error", message: { content: "sebagian" } }] }), success]);
    const r = await c.complete(input);
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(3);
  });

  it("biaya tidak dilaporkan → null; isi kosong → gagal", async () => {
    const noCost = json({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    const r = await client([noCost]).c.complete(input);
    expect(r.ok && r.cost).toBeNull();
    const empty = json({ choices: [{ message: { content: null } }] });
    const r2 = await client([empty, empty, empty]).c.complete(input);
    expect(r2.ok).toBe(false);
  });
});

describe("uji API key (GET /key)", () => {
  it("key diterima → pemakaian & sisa batas", async () => {
    const { c, calls } = client([json({ data: { label: "sk-or-…", usage: 1.25, limit: 10, limit_remaining: 8.75 } })]);
    expect(await c.checkKey()).toEqual({ ok: true, usage: 1.25, limitRemaining: 8.75 });
    expect(calls[0]!.url).toBe("https://openrouter.ai/api/v1/key");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-or-uji");
  });
  it("key ditolak / tidak terhubung → pesan jelas", async () => {
    expect(await client([json({ error: { message: "No auth" } }, 401)]).c.checkKey()).toEqual({ ok: false, status: 401, message: "API key OpenRouter ditolak." });
    const down = client([() => Promise.reject(new Error("ECONNRESET"))]);
    expect(await down.c.checkKey()).toEqual({ ok: false, status: null, message: "OpenRouter tidak bisa dihubungi." });
  });
});
