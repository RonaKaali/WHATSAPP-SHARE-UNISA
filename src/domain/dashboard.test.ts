import { describe, expect, it } from "vitest";
import assert from "node:assert/strict";
import { asPeriod, greeting, healthAlerts, percentShares, periodStart, rankByCount, replyRate, wibMonthStart } from "./dashboard";

describe("persentase bagian dari keseluruhan", () => {
  it("dibulatkan tetapi jumlahnya tetap 100", () => {
    assert.deepEqual(percentShares([1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(percentShares([7, 3, 4]), [50, 21, 29]);
    const shares = percentShares([123, 456, 789]);
    assert.equal(shares.reduce((a, b) => a + b, 0), 100);
  });

  it("semua nol menghasilkan nol, bukan pembagian dengan nol", () => {
    assert.deepEqual(percentShares([0, 0, 0]), [0, 0, 0]);
  });

  it("bagian yang ada isinya tidak dibulatkan menjadi 0 bila masih muat", () => {
    assert.deepEqual(percentShares([1, 999]), [1, 99]);
  });
});

describe("urutan Program Studi menurut jumlah Kontak", () => {
  it("terbanyak dulu; seri diurutkan menurut nama; yang kosong tetap ikut di bawah", () => {
    const ranked = rankByCount([
      { label: "S1 Pariwisata", count: 2 },
      { label: "S1 Ilmu Keperawatan", count: 5 },
      { label: "S1 Kebidanan", count: 2 },
      { label: "Profesi Ners", count: 0 },
    ]);
    assert.deepEqual(ranked.map((r) => r.label), ["S1 Ilmu Keperawatan", "S1 Kebidanan", "S1 Pariwisata", "Profesi Ners"]);
  });

  it("menghitung lebar batang relatif terhadap yang terbanyak", () => {
    const ranked = rankByCount([
      { label: "A", count: 4 },
      { label: "B", count: 1 },
      { label: "C", count: 0 },
    ]);
    assert.deepEqual(ranked.map((r) => r.width), [100, 25, 0]);
    assert.deepEqual(rankByCount([{ label: "A", count: 0 }]).map((r) => r.width), [0]);
  });
});

describe("sapaan menurut jam WIB", () => {
  it("pagi, siang, sore, malam", () => {
    assert.equal(greeting(new Date("2026-11-30T00:30:00Z")), "Selamat pagi"); // 07.30 WIB
    assert.equal(greeting(new Date("2026-11-30T05:00:00Z")), "Selamat siang"); // 12.00 WIB
    assert.equal(greeting(new Date("2026-11-30T09:00:00Z")), "Selamat sore"); // 16.00 WIB
    assert.equal(greeting(new Date("2026-11-30T13:00:00Z")), "Selamat malam"); // 20.00 WIB
    assert.equal(greeting(new Date("2026-11-29T20:30:00Z")), "Selamat malam"); // 03.30 WIB
  });
});

describe("periode & pemantauan (Fase 13)", () => {
  // Senin 7 Desember 2026 11.40 WIB = 04.40 UTC.
  const now = new Date("2026-12-07T04:40:00Z");
  it("awal periode dihitung dalam WIB", () => {
    expect(periodStart("hari", now).toISOString()).toBe("2026-12-06T17:00:00.000Z");
    expect(periodStart("7hari", now).toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(periodStart("30hari", now).toISOString()).toBe("2026-11-07T17:00:00.000Z");
    expect(periodStart("bulan", now).toISOString()).toBe("2026-11-30T17:00:00.000Z");
  });
  it("lewat tengah malam WIB tapi masih tanggal sebelumnya di UTC → sudah hari/bulan baru", () => {
    const earlyJan = new Date("2026-12-31T18:30:00Z"); // 1 Januari 2027 01.30 WIB
    expect(wibMonthStart(earlyJan).toISOString()).toBe("2026-12-31T17:00:00.000Z");
    expect(periodStart("hari", earlyJan).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
  it("periode tidak dikenal → 7 hari", () => {
    expect(asPeriod("hari")).toBe("hari");
    expect(asPeriod("xyz")).toBe("7hari");
    expect(asPeriod(undefined)).toBe("7hari");
  });
  it("tingkat balasan", () => {
    expect(replyRate(0, 0)).toBeNull();
    expect(replyRate(1, 3)).toBe(33);
    expect(replyRate(5, 4)).toBe(100);
  });
  it("peringatan runner & webhook", () => {
    const base = { now, lastHeartbeatAt: "2026-12-07T04:39:30Z", lastWebhookAt: "2026-12-07T03:00:00Z", alertHours: 24, hasWhatsappAccount: true, eventsFailed24h: 0 };
    expect(healthAlerts(base)).toEqual([]);
    expect(healthAlerts({ ...base, lastHeartbeatAt: "2026-12-07T04:37:00Z" })).toEqual([{ kind: "runner_stopped", minutes: 3 }]);
    expect(healthAlerts({ ...base, lastHeartbeatAt: "2026-12-07T04:38:00Z" })).toEqual([]);
    expect(healthAlerts({ ...base, lastHeartbeatAt: null })).toEqual([{ kind: "runner_never" }]);
    expect(healthAlerts({ ...base, alertHours: 1 })).toEqual([{ kind: "webhook_silent", hours: 1 }]);
    expect(healthAlerts({ ...base, lastWebhookAt: null })).toEqual([{ kind: "webhook_never" }]);
    expect(healthAlerts({ ...base, lastWebhookAt: null, hasWhatsappAccount: false })).toEqual([]);
    expect(healthAlerts({ ...base, eventsFailed24h: 2 })).toEqual([{ kind: "events_failed", count: 2 }]);
  });
});
