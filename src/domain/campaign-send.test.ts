import { describe, expect, it } from "vitest";
import assert from "node:assert/strict";
import { classifySendFailure, recipientErrorLabel, retryAfterWithJitter, throttleBackoffSeconds, isoToWibLocal, parseCampaignStats, percentOf, progressPercent, wibLocalToIso } from "./campaign-send";

const ctx = { consecutiveThrottles: 0, random: () => 0.5 };
const f = (code: string, extra: Partial<{ status: number; retryAfterSeconds: number; retryable: boolean }> = {}) =>
  classifySendFailure({ code, message: code, retryable: false, ...extra }, ctx);

describe("classifySendFailure", () => {
  it("429 → tunggu Retry-After × 1,0–1,25", () => {
    assert.deepEqual(f("rate_limit_exceeded", { status: 429, retryAfterSeconds: 40 }), { kind: "wait", seconds: 45, reason: "rate_limited" });
    const low = classifySendFailure({ code: "rate_limit_exceeded", message: "", retryable: true, status: 429, retryAfterSeconds: 40 }, { ...ctx, random: () => 0 });
    const high = classifySendFailure({ code: "rate_limit_exceeded", message: "", retryable: true, status: 429, retryAfterSeconds: 40 }, { ...ctx, random: () => 1 });
    assert.deepEqual([low.kind === "wait" && low.seconds, high.kind === "wait" && high.seconds], [40, 50]);
  });
  it("429 tanpa Retry-After → 60 detik × jitter", () => {
    assert.equal(retryAfterWithJitter(undefined, () => 0), 60);
    assert.equal(retryAfterWithJitter(undefined, () => 1), 75);
  });
  it("130429 / batas laju akun → backoff bertahap", () => {
    assert.deepEqual(f("130429"), { kind: "wait", seconds: 30, reason: "throttled" });
    assert.deepEqual(classifySendFailure({ code: "account_rate_limited", message: "", retryable: true }, { ...ctx, consecutiveThrottles: 2 }), {
      kind: "wait",
      seconds: 120,
      reason: "throttled",
    });
    assert.equal(throttleBackoffSeconds(10), 900);
  });
  it("quota_exceeded → gagal sementara (bisa dikirim ulang) dan Kampanye dijeda", () => {
    const d = f("quota_exceeded");
    assert.equal(d.kind, "fail");
    assert.ok(d.kind === "fail" && d.retryable && !d.optOut && d.pauseReason);
  });
  it("marketing_opted_out → gagal + Kontak Berhenti Berlangganan", () => {
    assert.deepEqual(f("marketing_opted_out"), { kind: "fail", retryable: false, optOut: true });
  });
  it("nomor tidak terdaftar dan template_param_* → gagal permanen", () => {
    assert.deepEqual(f("recipient_unavailable"), { kind: "fail", retryable: false, optOut: false });
    assert.deepEqual(f("template_param_count_mismatch"), { kind: "fail", retryable: false, optOut: false });
  });
  it("template_not_found → Kampanye dijeda dengan alasan", () => {
    const d = f("template_not_found");
    assert.equal(d.kind, "pause");
    assert.match(d.kind === "pause" ? d.reason : "", /template_not_found/);
  });
  it("API key belum dipasang / ditolak → Kampanye dijeda", () => {
    assert.equal(f("not_configured").kind, "pause");
    assert.equal(f("invalid_api_key", { status: 401 }).kind, "pause");
  });
  it("gangguan jaringan / 5xx → tunggu sebentar, penerima tidak gagal", () => {
    assert.deepEqual(f("network_error"), { kind: "wait", seconds: 30, reason: "transient" });
    assert.deepEqual(f("tidak_dikenal", { status: 503 }), { kind: "wait", seconds: 30, reason: "transient" });
  });
  it("kode tak dikenal → gagal, retryable mengikuti Kirimdev", () => {
    assert.deepEqual(f("sesuatu_baru", { retryable: true }), { kind: "fail", retryable: true, optOut: false });
  });
});

describe("recipientErrorLabel", () => {
  it("label untuk Admin", () => {
    assert.equal(recipientErrorLabel("recipient_unavailable"), "Nomor tidak terdaftar di WhatsApp");
    assert.equal(recipientErrorLabel("template_param_format"), "Isian variabel ditolak WhatsApp");
    assert.equal(recipientErrorLabel("kode_lain"), "kode_lain");
  });
});

describe("pantau Kampanye", () => {
  it("parseCampaignStats: kunci snake_case, nilai rusak jadi 0", () => {
    const s = parseCampaignStats({ total: 10, sent: 6, failed_retryable: "2", failed: 3, skipped: 1, read: -4, replied: "x" });
    expect(s).toMatchObject({ total: 10, sent: 6, failedRetryable: 2, failed: 3, skipped: 1, read: 0, replied: 0, pending: 0 });
    expect(parseCampaignStats(null).total).toBe(0);
  });

  it("progressPercent menghitung terkirim + gagal + dilewati", () => {
    expect(progressPercent(parseCampaignStats({ total: 10, sent: 6, failed: 3, skipped: 1 }))).toBe(100);
    expect(progressPercent(parseCampaignStats({ total: 3, sent: 1 }))).toBe(33);
    expect(progressPercent(parseCampaignStats({}))).toBe(0);
    expect(percentOf(1, 0)).toBe("–");
    expect(percentOf(1, 3)).toBe("33%");
  });

  it("jadwal WIB ↔ UTC", () => {
    expect(wibLocalToIso("2026-12-05T09:00")).toBe("2026-12-05T02:00:00.000Z");
    expect(wibLocalToIso("2026-12-01T03:30")).toBe("2026-11-30T20:30:00.000Z");
    expect(wibLocalToIso("2026-11-31T09:00")).toBeNull();
    expect(wibLocalToIso("besok pagi")).toBeNull();
    expect(isoToWibLocal("2026-11-30T20:30:00Z")).toBe("2026-12-01T03:30");
  });
});
