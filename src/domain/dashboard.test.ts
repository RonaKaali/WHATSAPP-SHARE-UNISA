import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { greeting, percentShares, rankByCount } from "./dashboard";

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
