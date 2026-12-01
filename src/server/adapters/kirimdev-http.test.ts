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

describe("HttpKirimdevClient.sendMessage", () => {
  it("ADR 0006: message_id yang bukan wamid tidak dipakai sebagai wamid; ID Kirimdev tetap disimpan", async () => {
    const { fetchFn } = stubFetch([ok({ id: "msg_01XYZ", message_id: "msg_01XYZ", status: "queued" })]);
    const result = await new HttpKirimdevClient({ apiKey: "k", fetchFn }).sendMessage("P", { type: "text", to: "+628111", body: "x" }, "k0");
    assert.deepEqual(result, { ok: true, wamid: null, providerId: "msg_01XYZ" });
  });

  const ok = (data: Record<string, unknown>) => json({ data: { id: "msg_1", object: "message", ...data }, request_id: "r" });

  it("pesan teks: POST ke /messages dengan Idempotency-Key, nomor tanpa +, wamid dari message_id", async () => {
    const { calls, fetchFn } = stubFetch([ok({ id: "msg_01ABC", message_id: "wamid.ABC", status: "sent" })]);
    const result = await new HttpKirimdevClient({ apiKey: "kdv_live_uji", fetchFn }).sendMessage(
      "PNID",
      { type: "text", to: "+6281234567890", body: "Halo, pendaftaran dibuka." },
      "11111111-1111-4111-8111-111111111111",
    );
    assert.deepEqual(result, { ok: true, wamid: "wamid.ABC", providerId: "msg_01ABC" });
    const call = calls[0]!;
    assert.equal(call.url, "https://api.kirimdev.com/v1/PNID/messages");
    assert.equal(call.init.method, "POST");
    const headers = new Headers(call.init.headers);
    assert.equal(headers.get("idempotency-key"), "11111111-1111-4111-8111-111111111111");
    assert.equal(headers.get("content-type"), "application/json");
    assert.deepEqual(JSON.parse(String(call.init.body)), {
      messaging_product: "whatsapp",
      to: "6281234567890",
      type: "text",
      text: { body: "Halo, pendaftaran dibuka." },
    });
  });

  it("Template dengan parameter body", async () => {
    const { calls, fetchFn } = stubFetch([ok({ message_id: "wamid.T" })]);
    await new HttpKirimdevClient({ apiKey: "k", fetchFn }).sendMessage(
      "PNID",
      { type: "template", to: "+6281234567890", templateName: "pmb_gelombang_2", language: "id", bodyParameters: ["Siti", "S1 Kebidanan"] },
      "22222222-2222-4222-8222-222222222222",
    );
    assert.deepEqual(JSON.parse(String(calls[0]!.init.body)).template, {
      name: "pmb_gelombang_2",
      language: { code: "id" },
      components: [{ type: "body", parameters: [{ type: "text", text: "Siti" }, { type: "text", text: "S1 Kebidanan" }] }],
    });
  });

  it("Template tanpa variabel: tanpa components", async () => {
    const { calls, fetchFn } = stubFetch([ok({ message_id: "wamid.T" })]);
    await new HttpKirimdevClient({ apiKey: "k", fetchFn }).sendMessage("P", { type: "template", to: "+628111", templateName: "x", language: "id", bodyParameters: [] }, "k1");
    assert.equal(JSON.parse(String(calls[0]!.init.body)).template.components, undefined);
  });

  it("pesan ditolak di tingkat pesan (data.error) → gagal tanpa retry untuk outside_24h_window", async () => {
    const { fetchFn } = stubFetch([ok({ status: "failed", error: { code: "outside_24h_window", message: "Window closed" } })]);
    const result = await new HttpKirimdevClient({ apiKey: "k", fetchFn }).sendMessage("P", { type: "text", to: "+628111", body: "x" }, "k2");
    assert.deepEqual(result, { ok: false, code: "outside_24h_window", message: "Window closed", retryable: false });
  });

  it("429 dan 5xx bisa diulang; 401 tidak", async () => {
    const limited = json({ error: { type: "rate_limit_error", code: "rate_limit_exceeded", message: "slow", request_id: "r" } }, 429, { "retry-after": "5" });
    const a = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([limited]).fetchFn }).sendMessage("P", { type: "text", to: "+628111", body: "x" }, "k3");
    assert.deepEqual(a, { ok: false, code: "rate_limit_exceeded", message: "slow", retryable: true, status: 429, retryAfterSeconds: 5 });
    const down = json({ error: { type: "api_error", code: "service_unavailable", message: "down", request_id: "r" } }, 503);
    const b = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([down]).fetchFn }).sendMessage("P", { type: "text", to: "+628111", body: "x" }, "k4");
    assert.equal(!b.ok && b.retryable, true);
    assert.equal(!b.ok && b.status, 503, "status HTTP ikut dikirim agar 5xx dikenali saat kirim Kampanye");
    const bad = json({ error: { type: "authentication_error", code: "invalid_api_key", message: "bad", request_id: "r" } }, 401);
    const c = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([bad]).fetchFn }).sendMessage("P", { type: "text", to: "+628111", body: "x" }, "k5");
    assert.equal(!c.ok && c.retryable, false);
  });
});

describe("HttpKirimdevClient.createTemplate", () => {
  const tpl = { name: "pmb_info", language: "id", category: "MARKETING" as const, components: [{ type: "BODY", text: "Halo {{1}}.", example: { body_text: [["Ayu"]] } }] };
  it("POST ke /{phone_number_id}/templates dengan nama, bahasa, kategori, komponen", async () => {
    const stub = stubFetch([json({ data: { name: "pmb_info", status: "pending" }, request_id: "r" })]);
    const r = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stub.fetchFn }).createTemplate("123", tpl);
    assert.deepEqual(r, { ok: true, status: "pending", alreadyExists: false });
    assert.equal(stub.calls[0]!.url, "https://api.kirimdev.com/v1/123/templates");
    assert.equal(stub.calls[0]!.init.method, "POST");
    assert.deepEqual(JSON.parse(String(stub.calls[0]!.init.body)), tpl);
  });
  it("409 template_already_exists dianggap sudah diajukan; 400 diteruskan sebagai kegagalan", async () => {
    const exists = json({ error: { type: "conflict_error", code: "template_already_exists", message: "exists", request_id: "r" } }, 409);
    assert.deepEqual(await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([exists]).fetchFn }).createTemplate("123", tpl), { ok: true, status: "pending", alreadyExists: true });
    const bad = json({ error: { type: "invalid_request_error", code: "invalid_field_value", message: "Body too long", request_id: "r" } }, 400);
    const r = await new HttpKirimdevClient({ apiKey: "k", fetchFn: stubFetch([bad]).fetchFn }).createTemplate("123", tpl);
    assert.deepEqual(r, { ok: false, code: "invalid_field_value", message: "Body too long", status: 400 });
  });
});
