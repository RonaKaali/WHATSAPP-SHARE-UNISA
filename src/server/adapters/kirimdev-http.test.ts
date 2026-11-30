import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { HttpKirimdevClient } from "./kirimdev-http";

type Call = { url: string; init: RequestInit };

/** fetch palsu: mengembalikan respons berurutan dan merekam permintaan. */
function stubFetch(responses: (() => Response)[]) {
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

const tpl = (name: string) => ({ id: `tpl_${name}`, object: "template", name, language: "id", category: "MARKETING", status: "approved", components: [{ type: "BODY", text: "Halo {{1}}" }] });

describe("HttpKirimdevClient.listTemplates", () => {
  it("mengambil semua halaman dengan cursor, semua status, memakai API key di header", async () => {
    const { calls, fetchFn } = stubFetch([
      json({ data: [tpl("a"), tpl("b")], has_more: true, next_cursor: "cur_2", request_id: "r1" }),
      json({ data: [tpl("c")], has_more: false, next_cursor: null, request_id: "r2" }),
    ]);
    const client = new HttpKirimdevClient({ apiKey: "kdv_live_uji", fetchFn });
    const result = await client.listTemplates("PNID");
    assert.ok(result.ok);
    assert.deepEqual(
      result.templates.map((t) => t.name),
      ["a", "b", "c"],
    );
    assert.equal(calls.length, 2);
    const first = new URL(calls[0]!.url);
    assert.equal(first.origin + first.pathname, "https://api.kirimdev.com/v1/PNID/templates");
    assert.equal(first.searchParams.get("status"), "all");
    assert.equal(first.searchParams.get("limit"), "100");
    assert.equal(first.searchParams.get("cursor"), null);
    assert.equal(new URL(calls[1]!.url).searchParams.get("cursor"), "cur_2");
    assert.equal(new Headers(calls[0]!.init.headers).get("authorization"), "Bearer kdv_live_uji");
  });

  it("API key salah → gagal dengan kode Kirimdev, tanpa data sebagian", async () => {
    const { fetchFn } = stubFetch([
      json({ error: { type: "authentication_error", code: "invalid_api_key", message: "Invalid API key", request_id: "r" } }, 401),
    ]);
    const result = await new HttpKirimdevClient({ apiKey: "salah", fetchFn }).listTemplates("PNID");
    assert.deepEqual(result, { ok: false, code: "invalid_api_key", message: "Invalid API key", status: 401 });
  });

  it("gagal di halaman kedua → seluruh hasil dianggap gagal", async () => {
    const { fetchFn } = stubFetch([
      json({ data: [tpl("a")], has_more: true, next_cursor: "c2" }),
      json({ error: { type: "api_error", code: "service_unavailable", message: "down", request_id: "r" } }, 503),
    ]);
    const result = await new HttpKirimdevClient({ apiKey: "k", fetchFn }).listTemplates("PNID");
    assert.equal(result.ok, false);
  });

  it("429 → retryAfterSeconds dari header Retry-After; tanpa header memakai 60 detik", async () => {
    const limited = (headers: Record<string, string>) =>
      json({ error: { type: "rate_limit_error", code: "rate_limit_exceeded", message: "slow down", request_id: "r" } }, 429, headers);
    const a = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([limited({ "retry-after": "17" })]).fetchFn }).listTemplates("P");
    assert.equal(!a.ok && a.retryAfterSeconds, 17);
    const b = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([limited({})]).fetchFn }).listTemplates("P");
    assert.equal(!b.ok && b.retryAfterSeconds, 60);
  });

  it("jaringan putus atau respons bukan JSON → network_error", async () => {
    const down = async () => {
      throw new TypeError("fetch failed");
    };
    const a = await new HttpKirimdevClient({ apiKey: "k", fetchFn: down as unknown as typeof fetch }).listTemplates("P");
    assert.equal(!a.ok && a.code, "network_error");
    const html = () => new Response("<html>bad gateway</html>", { status: 502 });
    const b = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([html]).fetchFn }).listTemplates("P");
    assert.equal(!b.ok && b.code, "http_502");
  });

  it("berhenti bila cursor tidak berubah (mencegah loop tanpa akhir)", async () => {
    const { calls, fetchFn } = stubFetch([json({ data: [tpl("a")], has_more: true, next_cursor: "x" }), json({ data: [tpl("b")], has_more: true, next_cursor: "x" })]);
    const result = await new HttpKirimdevClient({ apiKey: "k", fetchFn }).listTemplates("P");
    assert.equal(result.ok, false);
    assert.equal(calls.length, 2);
  });
});
