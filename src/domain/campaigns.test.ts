import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  campaignWarnings,
  mappingErrors,
  parseAudienceFilter,
  parseTestNumbers,
  parseVariableMapping,
  resolveParams,
  sendBlockers,
  type VariableMapping,
} from "./campaigns";

const template = { available: true, variableCount: 2, category: "MARKETING" };
const complete: VariableMapping[] = [
  { source: "name", value: "", fallback: "Sahabat UNISA" },
  { source: "study_program", value: "", fallback: "pilihan Anda" },
];

describe("resolveParams", () => {
  it("memakai data Kontak bila ada", () => {
    assert.deepEqual(resolveParams(complete, { name: "Rina", studyProgram: "S1 Kebidanan", cohortYear: 2027 }), ["Rina", "S1 Kebidanan"]);
  });
  it("memakai teks pengganti bila data Kontak kosong", () => {
    assert.deepEqual(resolveParams(complete, { name: "  ", studyProgram: null, cohortYear: null }), ["Sahabat UNISA", "pilihan Anda"]);
  });
  it("teks tetap dan Angkatan", () => {
    const mapping: VariableMapping[] = [
      { source: "fixed", value: " 15 Desember ", fallback: "" },
      { source: "cohort_year", value: "", fallback: "baru" },
    ];
    assert.deepEqual(resolveParams(mapping, { name: "", studyProgram: null, cohortYear: 2027 }), ["15 Desember", "2027"]);
    assert.deepEqual(resolveParams(mapping, { name: "", studyProgram: null, cohortYear: null }), ["15 Desember", "baru"]);
  });
  it("baris baru di nama Kontak tidak ikut terkirim", () => {
    assert.deepEqual(resolveParams([complete[0]!], { name: "Rina\nCalon", studyProgram: null, cohortYear: null }), ["Rina Calon"]);
  });
});

describe("mappingErrors", () => {
  it("lengkap", () => {
    assert.deepEqual(mappingErrors(complete, 2), [null, null]);
  });
  it("teks pengganti wajib untuk data Kontak", () => {
    const e = mappingErrors([{ source: "name", value: "", fallback: " " }, complete[1]!], 2);
    assert.match(e[0]!, /Teks pengganti kosong/);
    assert.equal(e[1], null);
  });
  it("teks tetap wajib diisi dan tanpa baris baru", () => {
    assert.match(mappingErrors([{ source: "fixed", value: "", fallback: "" }], 1)[0]!, /Teks tetap kosong/);
    assert.match(mappingErrors([{ source: "fixed", value: "a\nb", fallback: "" }], 1)[0]!, /baris baru/);
  });
  it("variabel tanpa pemetaan", () => {
    assert.match(mappingErrors([complete[0]!], 2)[1]!, /Pilih isian/);
  });
});

describe("parseVariableMapping", () => {
  it("menyesuaikan jumlah variabel Template", () => {
    assert.equal(parseVariableMapping(complete, 3).length, 3);
    assert.deepEqual(parseVariableMapping(complete, 1), [complete[0]]);
    assert.deepEqual(parseVariableMapping("rusak", 1), [{ source: "name", value: "", fallback: "" }]);
  });
});

describe("parseAudienceFilter", () => {
  it("membuang duplikat dan nilai rusak", () => {
    const f = parseAudienceFilter({ contact_types: ["mahasiswa_baru", "mahasiswa_baru"], cohort_years: [2026, 2027] });
    assert.deepEqual(f.contact_types, ["mahasiswa_baru"]);
    assert.deepEqual(f.cohort_years, [2027, 2026]);
    assert.deepEqual(parseAudienceFilter({ contact_types: ["admin"] }).contact_types, []);
    assert.deepEqual(parseAudienceFilter(null).label_ids, []);
  });
});

describe("sendBlockers", () => {
  it("siap dikirim", () => {
    assert.deepEqual(sendBlockers({ name: "PMB Gelombang 2", template, mapping: complete, eligible: 10 }), []);
  });
  it("tanpa penerima tidak bisa dikirim", () => {
    assert.ok(sendBlockers({ name: "X", template, mapping: complete, eligible: 0 }).some((b) => b.includes("Belum ada penerima")));
  });
  it("variabel belum lengkap tidak bisa dikirim", () => {
    const b = sendBlockers({ name: "X", template, mapping: [complete[0]!], eligible: 5 });
    assert.ok(b.some((x) => x.includes("variabel")));
  });
  it("Template belum dipilih atau tidak lagi tersedia", () => {
    assert.ok(sendBlockers({ name: "X", template: null, mapping: [], eligible: 5 }).some((x) => x.includes("Template belum dipilih")));
    assert.ok(
      sendBlockers({ name: "X", template: { ...template, available: false }, mapping: complete, eligible: 5 }).some((x) => x.includes("tidak lagi disetujui")),
    );
  });
});

describe("campaignWarnings", () => {
  it("melebihi batas harian", () => {
    const w = campaignWarnings({ kind: "promosi", eligible: 251, dailyRecipientWarning: 250, templateCategory: "MARKETING" });
    assert.equal(w.length, 1);
    assert.match(w[0]!, /batas harian/);
    assert.equal(campaignWarnings({ kind: "promosi", eligible: 250, dailyRecipientWarning: 250, templateCategory: "MARKETING" }).length, 0);
  });
  it("Kampanye Informasi dengan Template Marketing", () => {
    assert.match(campaignWarnings({ kind: "informasi", eligible: 5, dailyRecipientWarning: 250, templateCategory: "MARKETING" })[0]!, /Marketing/);
    assert.equal(campaignWarnings({ kind: "informasi", eligible: 5, dailyRecipientWarning: 250, templateCategory: "UTILITY" }).length, 0);
  });
});

describe("parseTestNumbers", () => {
  it("menormalkan dan membuang duplikat", () => {
    assert.deepEqual(parseTestNumbers("0812-3456-7890, +62 812 3456 7890\n081298765432"), { ok: true, numbers: ["+6281234567890", "+6281298765432"] });
  });
  it("maksimal 5 nomor", () => {
    const r = parseTestNumbers(["0812111111111", "0812111111112", "0812111111113", "0812111111114", "0812111111115", "0812111111116"].join(","));
    assert.equal(r.ok, false);
  });
  it("menolak nomor tidak valid dan isian kosong", () => {
    assert.equal(parseTestNumbers("12345").ok, false);
    assert.equal(parseTestNumbers("  ").ok, false);
  });
});
