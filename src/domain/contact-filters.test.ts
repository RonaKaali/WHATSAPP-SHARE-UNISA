import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { CONTACTS_PAGE_SIZE, contactFiltersQuery, hasActiveFilter, pageCount, parseContactFilters } from "./contact-filters";

const PROGRAM = "7b2c1f3e-8a4d-4f1e-9c2b-1a2b3c4d5e6f";
const LABEL = "11111111-2222-4333-8444-555555555555";

describe("filter daftar Kontak dari URL", () => {
  it("tanpa parameter: semua Kontak, halaman 1", () => {
    assert.deepEqual(parseContactFilters({}), {
      q: "",
      contactType: null,
      studyProgramId: null,
      cohortYear: null,
      labelId: null,
      consentStatus: null,
      page: 1,
    });
  });

  it("membaca semua filter yang valid", () => {
    assert.deepEqual(
      parseContactFilters({ q: "  Siti ", jenis: "mahasiswa_baru", prodi: PROGRAM, angkatan: "2026", label: LABEL, persetujuan: "opted_out", hal: "3" }),
      { q: "Siti", contactType: "mahasiswa_baru", studyProgramId: PROGRAM, cohortYear: 2026, labelId: LABEL, consentStatus: "opted_out", page: 3 },
    );
  });

  it("mengabaikan nilai yang tidak valid alih-alih error", () => {
    assert.deepEqual(
      parseContactFilters({ jenis: "dosen", prodi: "abc", angkatan: "26", label: "x", persetujuan: "maybe", hal: "-2" }),
      parseContactFilters({}),
    );
    assert.equal(parseContactFilters({ hal: "abc" }).page, 1);
    assert.equal(parseContactFilters({ hal: "1.5" }).page, 1);
  });

  it("memakai nilai pertama bila parameter berulang, dan membatasi panjang kata kunci", () => {
    assert.equal(parseContactFilters({ q: ["Ani", "Budi"] }).q, "Ani");
    assert.equal(parseContactFilters({ q: "a".repeat(200) }).q.length, 100);
  });

  it("menyusun ulang URL tanpa parameter kosong, dengan halaman pilihan", () => {
    const filters = parseContactFilters({ q: "Siti Aminah", jenis: "calon_mahasiswa", hal: "4" });
    assert.equal(contactFiltersQuery(filters, 2), "?q=Siti+Aminah&jenis=calon_mahasiswa&hal=2");
    assert.equal(contactFiltersQuery(filters, 1), "?q=Siti+Aminah&jenis=calon_mahasiswa");
    assert.equal(contactFiltersQuery(parseContactFilters({}), 1), "");
  });

  it("tahu apakah ada filter aktif", () => {
    assert.equal(hasActiveFilter(parseContactFilters({ hal: "2" })), false);
    assert.equal(hasActiveFilter(parseContactFilters({ angkatan: "2026" })), true);
  });

  it("menghitung jumlah halaman", () => {
    assert.equal(CONTACTS_PAGE_SIZE, 25);
    assert.equal(pageCount(0), 1);
    assert.equal(pageCount(25), 1);
    assert.equal(pageCount(26), 2);
  });
});
