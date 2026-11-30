import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { listTime, messageTime, serviceWindow } from "./inbox";

const NOW = new Date("2026-11-30T05:00:00Z"); // 12:00 WIB

describe("serviceWindow (Jendela Layanan)", () => {
  it("terbuka sampai 24 jam setelah pesan terakhir dari Kontak", () => {
    assert.deepEqual(serviceWindow("2026-11-29T06:00:00Z", NOW), { open: true, closesAt: "2026-11-30T06:00:00.000Z" });
    assert.equal(serviceWindow("2026-11-29T05:00:00Z", NOW).open, false);
  });
  it("tertutup bila Kontak belum pernah mengirim pesan", () => {
    assert.deepEqual(serviceWindow(null, NOW), { open: false, closesAt: null });
  });
});

describe("listTime (WIB)", () => {
  it("hari ini → jam; kemarin; tahun ini → tanggal; tahun lalu → tanggal lengkap", () => {
    assert.equal(listTime("2026-11-30T02:05:00Z", NOW), "09:05");
    assert.equal(listTime("2026-11-29T17:01:00Z", NOW), "00:01", "29 Nov 17:01 UTC sudah 30 Nov di WIB");
    assert.equal(listTime("2026-11-29T16:59:00Z", NOW), "Kemarin", "23:59 WIB tanggal 29");
    assert.equal(listTime("2026-11-29T10:00:00Z", NOW), "Kemarin");
    assert.match(listTime("2026-10-02T10:00:00Z", NOW), /^2 Okt/);
    assert.match(listTime("2025-10-02T10:00:00Z", NOW), /2025/);
  });
  it("jam pesan", () => {
    assert.equal(messageTime("2026-11-30T02:05:00Z"), "09:05");
  });
});

describe("windowRemainingText (Clock palsu)", () => {
  it("jam dan menit tersisa; di bawah 1 jam hanya menit", async () => {
    const { windowRemainingText } = await import("./inbox");
    const now = new Date("2026-11-30T05:00:00Z");
    assert.equal(windowRemainingText("2026-11-30T10:12:30Z", now), "5 jam 12 menit");
    assert.equal(windowRemainingText("2026-11-30T07:00:00Z", now), "2 jam");
    assert.equal(windowRemainingText("2026-11-30T05:08:00Z", now), "8 menit");
    assert.equal(windowRemainingText("2026-11-30T05:00:20Z", now), "1 menit");
  });
});

describe("parseInboxTab", () => {
  it("Semua hanya untuk Admin; bawaan Menunggu staf", async () => {
    const { parseInboxTab } = await import("./inbox");
    assert.equal(parseInboxTab("semua", true), "semua");
    assert.equal(parseInboxTab("semua", false), "menunggu");
    assert.equal(parseInboxTab("saya", false), "saya");
    assert.equal(parseInboxTab(undefined, true), "menunggu");
  });
});
