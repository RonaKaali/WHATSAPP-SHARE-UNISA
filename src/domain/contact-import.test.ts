import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  IMPORT_FIELDS,
  IMPORT_MAX_ROWS,
  applyMapping,
  cellText,
  classifyExisting,
  guessMapping,
  parseCsv,
  rejectedRowsCsv,
  splitSheet,
  validateImportRows,
  type ImportField,
  type ImportMapping,
  type ImportRecord,
  type ImportProgram,
} from "./contact-import";

const TODAY = "2026-11-30";
const S1_KEP = "aaaaaaaa-0000-4000-8000-000000000001";
const S1_BID = "aaaaaaaa-0000-4000-8000-000000000002";
const PRO_BID = "aaaaaaaa-0000-4000-8000-000000000003";
const OLD = "aaaaaaaa-0000-4000-8000-000000000004";

const PROGRAMS: ImportProgram[] = [
  { id: S1_KEP, name: "Ilmu Keperawatan", level: "S1", isActive: true },
  { id: S1_BID, name: "Kebidanan", level: "S1", isActive: true },
  { id: PRO_BID, name: "Kebidanan", level: "Profesi", isActive: true },
  { id: OLD, name: "Farmasi", level: "D3", isActive: false },
];

function record(values: Partial<Record<ImportField, string>>, line = 2): ImportRecord {
  return { line, values: { phone: "081234567890", ...values } };
}

function validate(records: ImportRecord[]) {
  return validateImportRows(records, { today: TODAY, programs: PROGRAMS });
}

function only(records: ImportRecord[]) {
  const result = validate(records);
  assert.equal(result.rejected.length, 0, JSON.stringify(result.rejected));
  assert.equal(result.accepted.length, 1);
  return result.accepted[0]!;
}

function reasons(values: Partial<Record<ImportField, string>>): string[] {
  const result = validate([record(values)]);
  assert.equal(result.accepted.length, 0, "baris seharusnya ditolak");
  return result.rejected[0]!.reasons;
}

describe("parseCsv", () => {
  it("membaca koma, tanda kutip, koma di dalam kutip, dan baris CRLF", () => {
    const text = 'nama,nomor_whatsapp\r\n"Aminah, Siti",0812\r\n"Kata ""kutip""",0813\r\n';
    assert.deepEqual(parseCsv(text), [
      ["nama", "nomor_whatsapp"],
      ["Aminah, Siti", "0812"],
      ['Kata "kutip"', "0813"],
    ]);
  });

  it("mengenali titik koma (format Excel Indonesia) dan membuang BOM", () => {
    assert.deepEqual(parseCsv("﻿nama;nomor_whatsapp\nSiti;0812\n"), [
      ["nama", "nomor_whatsapp"],
      ["Siti", "0812"],
    ]);
  });

  it("baris baru di dalam kutip tetap satu sel", () => {
    assert.deepEqual(parseCsv('a,b\n"x\ny",z'), [
      ["a", "b"],
      ["x\ny", "z"],
    ]);
  });
});

describe("cellText (sel Excel)", () => {
  it("angka, tanggal, boolean, dan kosong", () => {
    assert.equal(cellText(81234567890), "81234567890");
    assert.equal(cellText(new Date(Date.UTC(2026, 10, 2))), "2026-11-02");
    assert.equal(cellText(null), "");
    assert.equal(cellText(true), "TRUE");
    assert.equal(cellText("  Siti "), "Siti");
  });

  it("angka berformat ilmiah dari Excel dikembalikan jadi digit utuh", () => {
    assert.equal(cellText("6.2812345678E12"), "6281234567800");
    assert.equal(cellText("8.1234567890E+10"), "81234567890");
  });
});

describe("splitSheet", () => {
  it("baris pertama = judul kolom; baris kosong dilewati tetapi nomor baris tetap sesuai file", () => {
    const sheet = splitSheet([["Nama", "Nomor_WhatsApp"], ["Siti", "0812"], ["", "  "], ["Rina", "0813"]]);
    assert.deepEqual(sheet.headers, ["Nama", "Nomor_WhatsApp"]);
    assert.deepEqual(sheet.rows, [
      { line: 2, cells: ["Siti", "0812"] },
      { line: 4, cells: ["Rina", "0813"] },
    ]);
  });

  it("file tanpa isi", () => {
    assert.deepEqual(splitSheet([]), { headers: [], rows: [] });
  });
});

describe("guessMapping", () => {
  it("judul kolom file contoh dipetakan, tanpa peduli huruf besar/kecil dan spasi", () => {
    const mapping = guessMapping([
      "NAMA",
      "Nomor WhatsApp",
      "jenis",
      "Program_Studi",
      "angkatan",
      "label",
      "PERSETUJUAN",
      "tanggal persetujuan",
      "Sumber Persetujuan",
    ]);
    assert.deepEqual(
      IMPORT_FIELDS.map((f) => mapping[f]),
      [0, 1, 2, 3, 4, 5, 6, 7, 8],
    );
  });

  it("nama kolom lain yang umum dikenali; kolom tak dikenal dibiarkan kosong", () => {
    const mapping = guessMapping(["No. HP", "Nama Lengkap", "Prodi", "Catatan"]);
    assert.equal(mapping.phone, 0);
    assert.equal(mapping.name, 1);
    assert.equal(mapping.studyProgram, 2);
    assert.equal(mapping.cohortYear, null);
  });
});

describe("applyMapping", () => {
  it("mengambil sel sesuai pemetaan", () => {
    const mapping = { ...guessMapping([]), phone: 1, name: 0 } as ImportMapping;
    const records = applyMapping([{ line: 2, cells: ["Siti", "0812"] }], mapping);
    assert.deepEqual(records, [{ line: 2, values: { name: "Siti", phone: "0812" } }]);
  });
});

describe("validateImportRows", () => {
  it("baris minimal: hanya nomor", () => {
    const row = only([record({ phone: "0812-3456-7890" })]);
    assert.equal(row.phoneE164, "+6281234567890");
    assert.equal(row.name, null);
    assert.equal(row.contactType, null);
    assert.equal(row.consentStatus, null);
    assert.deepEqual(row.labelNames, []);
  });

  it("nomor dalam format angka Excel (tanpa 0 di depan) diterima", () => {
    assert.equal(only([record({ phone: cellText(81234567890) })]).phoneE164, "+6281234567890");
    assert.equal(only([record({ phone: cellText("6.281234567890E12") })]).phoneE164, "+6281234567890");
  });

  it("nomor kosong atau bukan seluler Indonesia ditolak dengan alasan", () => {
    assert.match(reasons({ phone: "" })[0]!, /nomor_whatsapp: Isi nomor WhatsApp/);
    assert.match(reasons({ phone: "021-555-1234" })[0]!, /bukan nomor seluler|nomor Indonesia/);
  });

  it("baris lengkap", () => {
    const row = only([
      record({
        name: "Siti Aminah",
        contactType: "Calon Mahasiswa",
        studyProgram: "ilmu keperawatan",
        cohortYear: "2027",
        labels: "Pameran 2026; SMA 1 Bandung, pameran 2026",
        consentStatus: "Setuju",
        consentDate: "02/11/2026",
        consentSource: "Pameran pendidikan",
      }),
    ]);
    assert.deepEqual(row, {
      line: 2,
      phoneE164: "+6281234567890",
      name: "Siti Aminah",
      contactType: "calon_mahasiswa",
      studyProgramId: S1_KEP,
      cohortYear: 2027,
      labelNames: ["Pameran 2026", "SMA 1 Bandung"],
      consentStatus: "opted_in",
      consentAt: "2026-11-02T00:00:00+07:00",
      consentSource: "Pameran pendidikan",
    });
  });

  it("jenis Kontak: label UI, nilai database, atau kosong", () => {
    assert.equal(only([record({ contactType: "mahasiswa_baru" })]).contactType, "mahasiswa_baru");
    assert.equal(only([record({ contactType: "MAHASISWA BARU" })]).contactType, "mahasiswa_baru");
    assert.equal(only([record({ contactType: "belum diketahui" })]).contactType, null);
    assert.match(reasons({ contactType: "dosen" })[0]!, /^jenis:/);
  });

  it("Program Studi: dikenali dengan atau tanpa jenjang; tidak dikenal, nonaktif, atau ambigu → ditolak", () => {
    assert.equal(only([record({ studyProgram: "S1 Ilmu Keperawatan" })]).studyProgramId, S1_KEP);
    assert.equal(only([record({ studyProgram: "profesi kebidanan" })]).studyProgramId, PRO_BID);
    assert.equal(only([record({ studyProgram: "Kebidanan (S1)" })]).studyProgramId, S1_BID);
    assert.match(reasons({ studyProgram: "Teknik Sipil" })[0]!, /program_studi: .*tidak dikenal/);
    assert.match(reasons({ studyProgram: "Farmasi" })[0]!, /nonaktif/);
    assert.match(reasons({ studyProgram: "Kebidanan" })[0]!, /lebih dari satu jenjang/);
  });

  it("Angkatan harus tahun 4 digit dalam rentang", () => {
    assert.equal(only([record({ cohortYear: "2026" })]).cohortYear, 2026);
    assert.match(reasons({ cohortYear: "26" })[0]!, /^angkatan:/);
    assert.match(reasons({ cohortYear: "2099" })[0]!, /^angkatan:/);
  });

  it("label terlalu panjang ditolak", () => {
    assert.match(reasons({ labels: "x".repeat(41) })[0]!, /^label:/);
  });

  it("Persetujuan: Setuju wajib tanggal & sumber; Berhenti Berlangganan boleh tanpa tanggal", () => {
    const missing = reasons({ consentStatus: "setuju" });
    assert.ok(missing.some((r) => r.startsWith("tanggal_persetujuan:")));
    assert.ok(missing.some((r) => r.startsWith("sumber_persetujuan:")));

    const out = only([record({ consentStatus: "Berhenti Berlangganan" })]);
    assert.equal(out.consentStatus, "opted_out");
    assert.equal(out.consentAt, null);

    assert.equal(only([record({ consentStatus: "Belum ada data" })]).consentStatus, null);
    assert.match(reasons({ consentStatus: "mungkin" })[0]!, /^persetujuan:/);
  });

  it("tanggal Persetujuan: beberapa format; tanggal masa depan atau tidak valid ditolak", () => {
    const base = { consentStatus: "setuju", consentSource: "Formulir PMB online" };
    assert.equal(only([record({ ...base, consentDate: "2026-11-02" })]).consentAt, "2026-11-02T00:00:00+07:00");
    assert.equal(only([record({ ...base, consentDate: "2-11-2026" })]).consentAt, "2026-11-02T00:00:00+07:00");
    // Nomor seri tanggal Excel (46328 = 2026-11-02).
    assert.equal(only([record({ ...base, consentDate: "46328" })]).consentAt, "2026-11-02T00:00:00+07:00");
    assert.match(reasons({ ...base, consentDate: "2026-12-01" })[0]!, /setelah hari ini/);
    assert.match(reasons({ ...base, consentDate: "31/02/2026" })[0]!, /tidak valid/);
  });

  it("semua alasan dalam satu baris dikumpulkan", () => {
    assert.equal(reasons({ phone: "abc", cohortYear: "x", studyProgram: "Teknik Sipil" }).length, 3);
  });

  it("nomor yang sama di dalam file: baris pertama dipakai, berikutnya duplikat", () => {
    const result = validate([record({ name: "A" }, 2), record({ phone: "+62 812 3456 7890", name: "B" }, 3), record({ phone: "0813 1111 2222" }, 4)]);
    assert.deepEqual(
      result.accepted.map((r) => r.line),
      [2, 4],
    );
    assert.deepEqual(result.duplicatesInFile, [{ line: 3, phoneE164: "+6281234567890", firstLine: 2 }]);
  });

  it(`lebih dari ${IMPORT_MAX_ROWS} baris tidak diproses`, () => {
    const many = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => record({}, i + 2));
    assert.throws(() => validate(many), /maksimal/);
  });
});

describe("classifyExisting", () => {
  it("memisahkan Kontak baru dari yang nomornya sudah ada", () => {
    const { accepted } = validate([record({}, 2), record({ phone: "0813 1111 2222" }, 3)]);
    const { toCreate, existing } = classifyExisting(accepted, new Set(["+6281311112222"]));
    assert.deepEqual(
      toCreate.map((r) => r.line),
      [2],
    );
    assert.deepEqual(
      existing.map((r) => r.line),
      [3],
    );
  });
});

describe("rejectedRowsCsv", () => {
  it("judul + alasan; sel dikutip bila perlu; rumus dinetralkan", () => {
    const csv = rejectedRowsCsv(["nama", "nomor"], [
      { line: 2, cells: ["Siti, A", "=HYPERLINK(1)"], reasons: ["nomor: salah"] },
      { line: 3, cells: ["Rina"], reasons: ["a", "b"] },
    ]);
    assert.equal(
      csv,
      '﻿baris,nama,nomor,alasan\r\n2,"Siti, A",\'=HYPERLINK(1),nomor: salah\r\n3,Rina,,a; b\r\n',
    );
  });

  it("nomor +62 tidak dianggap rumus", () => {
    assert.match(rejectedRowsCsv(["nomor"], [{ line: 2, cells: ["+6281234"], reasons: ["x"] }]), /,\+6281234,/);
  });
});

describe("file contoh di /public", () => {
  // Nama Program Studi sama dengan supabase/seed/study_programs.sql.
  const seeded: ImportProgram[] = [
    { id: S1_KEP, name: "Ilmu Keperawatan", level: "S1", isActive: true },
    { id: S1_BID, name: "Kebidanan", level: "S1", isActive: true },
    { id: PRO_BID, name: "Ners", level: "Profesi", isActive: true },
  ];

  async function check(grid: string[][]) {
    const { headers, rows } = splitSheet(grid);
    const records = applyMapping(rows, guessMapping(headers));
    const result = validateImportRows(records, { today: TODAY, programs: seeded });
    assert.deepEqual(result.rejected, []);
    assert.equal(result.accepted.length, 3);
    assert.deepEqual(
      result.accepted.map((r) => r.phoneE164),
      ["+6281234567890", "+6281322223333", "+6285711112222"],
    );
  }

  it("CSV contoh lolos validasi", async () => {
    const { readFile } = await import("node:fs/promises");
    await check(parseCsv(await readFile("public/contoh-impor-kontak.csv", "utf8")));
  });

  it("Excel contoh lolos validasi (dibaca seperti di browser)", async () => {
    const { readSheet } = await import("read-excel-file/node");
    const data = await readSheet("public/contoh-impor-kontak.xlsx", { parseNumber: (s: string) => s });
    await check(data.map((row) => row.map((cell) => cellText(cell))));
  });

  it("Excel dengan nomor & angkatan sebagai angka dan tanggal sebagai tanggal", async () => {
    const { readSheet } = await import("read-excel-file/node");
    const data = await readSheet("src/test/fixtures/impor-angka.xlsx", { parseNumber: (s: string) => s });
    const { headers, rows } = splitSheet(data.map((row) => row.map((cell) => cellText(cell))));
    const result = validateImportRows(applyMapping(rows, guessMapping(headers)), { today: TODAY, programs: seeded });
    assert.deepEqual(result.rejected, []);
    assert.deepEqual(
      result.accepted.map((r) => [r.phoneE164, r.cohortYear, r.consentAt]),
      [
        ["+6281234567890", 2027, "2026-11-02T00:00:00+07:00"],
        ["+6281311112222", 2026, null],
      ],
    );
  });
});
