import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { normalizeIndonesianMobile } from "./phone";

describe("normalisasi nomor WhatsApp Kontak", () => {
  it("mengubah format lokal 08… menjadi E.164 +628…", () => {
    assert.deepEqual(normalizeIndonesianMobile("0812-3456-7890"), { ok: true, e164: "+6281234567890" });
  });

  it("menerima awalan 62, +62 dengan spasi, dan 8… tanpa awalan", () => {
    for (const input of ["6281234567890", "+62 812 3456 7890", "81234567890", "(0812) 3456.7890"]) {
      assert.deepEqual(normalizeIndonesianMobile(input), { ok: true, e164: "+6281234567890" }, input);
    }
  });

  it("menerima panjang nomor seluler terpendek dan terpanjang yang wajar", () => {
    assert.deepEqual(normalizeIndonesianMobile("0812345678"), { ok: true, e164: "+62812345678" });
    assert.deepEqual(normalizeIndonesianMobile("0812345678901"), { ok: true, e164: "+62812345678901" });
  });

  it("menerima kode negara yang diikuti 0 (+62 0812…), kebiasaan penulisan yang umum", () => {
    assert.deepEqual(normalizeIndonesianMobile("+62 0812-3456-7890"), { ok: true, e164: "+6281234567890" });
  });

  it("menolak input kosong", () => {
    assert.deepEqual(normalizeIndonesianMobile("   "), { ok: false, reason: "kosong" });
  });

  it("menolak nomor negara lain", () => {
    assert.deepEqual(normalizeIndonesianMobile("+1 415 555 2671"), { ok: false, reason: "bukan_nomor_indonesia" });
  });

  it("menolak nomor telepon rumah (bukan seluler)", () => {
    assert.deepEqual(normalizeIndonesianMobile("022-7300000"), { ok: false, reason: "bukan_nomor_seluler" });
  });

  it("menolak nomor yang terlalu pendek atau terlalu panjang", () => {
    assert.deepEqual(normalizeIndonesianMobile("081234567"), { ok: false, reason: "panjang_tidak_valid" });
    assert.deepEqual(normalizeIndonesianMobile("08123456789012"), { ok: false, reason: "panjang_tidak_valid" });
  });

  it("menolak teks yang memuat huruf", () => {
    assert.deepEqual(normalizeIndonesianMobile("0812abc4567"), { ok: false, reason: "karakter_tidak_valid" });
  });
});
