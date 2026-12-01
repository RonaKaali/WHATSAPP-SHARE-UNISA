/**
 * Impor Kontak dari CSV/Excel: membaca file menjadi tabel teks, memetakan kolom, dan memvalidasi tiap baris.
 * Semua fungsi di sini murni (tanpa database), sehingga dipakai di browser (pratinjau) dan di server (penentu akhir).
 */
import { normalizeIndonesianMobile } from "./phone";
import { startOfJakartaDay } from "./jakarta-date";
import { CONSENT_SOURCE_MAX, MIN_COHORT_YEAR, NAME_MAX, maxCohortYear, phoneErrorMessage, type ContactType } from "./contacts";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 5000;
export const LABEL_NAME_MAX = 40;

export const IMPORT_FIELDS = [
  "name",
  "phone",
  "contactType",
  "studyProgram",
  "cohortYear",
  "labels",
  "consentStatus",
  "consentDate",
  "consentSource",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Judul kolom di file contoh; juga dipakai sebagai awalan alasan penolakan. */
export const IMPORT_COLUMN: Record<ImportField, string> = {
  name: "nama",
  phone: "nomor_whatsapp",
  contactType: "jenis",
  studyProgram: "program_studi",
  cohortYear: "angkatan",
  labels: "label",
  consentStatus: "persetujuan",
  consentDate: "tanggal_persetujuan",
  consentSource: "sumber_persetujuan",
};

export const IMPORT_FIELD_LABEL: Record<ImportField, string> = {
  name: "Nama",
  phone: "Nomor WhatsApp",
  contactType: "Jenis Kontak",
  studyProgram: "Program Studi",
  cohortYear: "Angkatan",
  labels: "Label",
  consentStatus: "Persetujuan",
  consentDate: "Tanggal Persetujuan",
  consentSource: "Sumber Persetujuan",
};

export const IMPORT_FIELD_HINT: Record<ImportField, string> = {
  name: "Boleh kosong.",
  phone: "Wajib. 0812…, 62812…, atau +62 812…",
  contactType: "Calon Mahasiswa, Mahasiswa Baru, atau kosong.",
  studyProgram: "Nama Program Studi, mis. S1 Kebidanan.",
  cohortYear: "Tahun 4 digit, mis. 2027.",
  labels: "Pisahkan beberapa label dengan koma. Label baru dibuat otomatis.",
  consentStatus: "Setuju, Berhenti Berlangganan, atau kosong.",
  consentDate: "Wajib bila Setuju. 2026-11-02 atau 02/11/2026.",
  consentSource: "Wajib bila Setuju, mis. Pameran pendidikan.",
};

// ---------------------------------------------------------------------------------------------
// Membaca file

/** CSV → tabel teks. Pemisah koma atau titik koma (Excel berbahasa Indonesia) dikenali dari baris pertama. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = (firstLine.match(/;/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** "6.28123E12" (angka besar yang ditulis Excel secara ilmiah) → digit utuh. */
function expandScientific(text: string): string | null {
  const m = /^(\d)(?:\.(\d+))?E\+?(\d{1,2})$/i.exec(text);
  if (!m) return null;
  const digits = m[1]! + (m[2] ?? "");
  const exponent = Number(m[3]);
  if (exponent < digits.length - 1) return null;
  return digits + "0".repeat(exponent - (digits.length - 1));
}

/** Satu sel spreadsheet → teks. Tanggal Excel dibaca apa adanya (tanpa geser zona waktu). */
export function cellText(value: string | number | boolean | Date | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  const text = String(value).trim();
  return expandScientific(text) ?? text;
}

export type SheetRow = { line: number; cells: string[] };

/** Baris pertama = judul kolom. Baris kosong dilewati; `line` = nomor baris di file (judul = 1). */
export function splitSheet(grid: string[][]): { headers: string[]; rows: SheetRow[] } {
  if (grid.length === 0) return { headers: [], rows: [] };
  const headers = grid[0]!.map((h) => h.trim());
  const rows: SheetRow[] = [];
  grid.slice(1).forEach((cells, i) => {
    if (cells.some((c) => c.trim() !== "")) rows.push({ line: i + 2, cells });
  });
  return { headers, rows };
}

// ---------------------------------------------------------------------------------------------
// Pemetaan kolom

export type ImportMapping = Record<ImportField, number | null>;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const HEADER_ALIASES: Record<ImportField, string[]> = {
  name: ["nama", "namalengkap", "name", "fullname", "namakontak"],
  phone: ["nomorwhatsapp", "nowhatsapp", "nomorwa", "nowa", "whatsapp", "wa", "nomorhp", "nohp", "hp", "telepon", "notelp", "nomortelepon", "phone", "nomor"],
  contactType: ["jenis", "jeniskontak", "tipe", "kategori", "type"],
  studyProgram: ["programstudi", "prodi", "jurusan", "studyprogram"],
  cohortYear: ["angkatan", "tahunmasuk", "tahunangkatan"],
  labels: ["label", "labels", "tag", "tags"],
  consentStatus: ["persetujuan", "statuspersetujuan", "consent", "izin"],
  consentDate: ["tanggalpersetujuan", "tglpersetujuan", "tanggalizin"],
  consentSource: ["sumberpersetujuan", "sumberizin", "sumber"],
};

/** Tebakan pemetaan dari judul kolom; pengguna tetap bisa mengubahnya. */
export function guessMapping(headers: string[]): ImportMapping {
  const keys = headers.map(squash);
  const used = new Set<number>();
  const mapping = {} as ImportMapping;
  for (const field of IMPORT_FIELDS) {
    let found: number | null = null;
    for (const alias of HEADER_ALIASES[field]) {
      const index = keys.findIndex((k, i) => k === alias && !used.has(i));
      if (index !== -1) {
        found = index;
        break;
      }
    }
    if (found !== null) used.add(found);
    mapping[field] = found;
  }
  return mapping;
}

export type ImportRecord = { line: number; values: Partial<Record<ImportField, string>> };

export function applyMapping(rows: SheetRow[], mapping: ImportMapping): ImportRecord[] {
  return rows.map(({ line, cells }) => {
    const values: Partial<Record<ImportField, string>> = {};
    for (const field of IMPORT_FIELDS) {
      const index = mapping[field];
      if (index !== null && index !== undefined) values[field] = (cells[index] ?? "").trim();
    }
    return { line, values };
  });
}

// ---------------------------------------------------------------------------------------------
// Validasi baris

export type ImportProgram = { id: string; name: string; level: string; isActive: boolean };

/** Nilai null = kolom kosong: Kontak baru memakai nilai bawaan, Kontak yang diperbarui tidak diubah. */
export type ImportRow = {
  line: number;
  phoneE164: string;
  name: string | null;
  contactType: Exclude<ContactType, "unknown"> | null;
  studyProgramId: string | null;
  cohortYear: number | null;
  labelNames: string[];
  consentStatus: "opted_in" | "opted_out" | null;
  consentAt: string | null;
  consentSource: string | null;
};

export type RejectedRecord = { line: number; reasons: string[] };
export type InFileDuplicate = { line: number; phoneE164: string; firstLine: number };

const CONTACT_TYPE_WORDS: Record<string, Exclude<ContactType, "unknown"> | null> = {
  calonmahasiswa: "calon_mahasiswa",
  calon: "calon_mahasiswa",
  camaba: "calon_mahasiswa",
  mahasiswabaru: "mahasiswa_baru",
  maba: "mahasiswa_baru",
  belumdiketahui: null,
  unknown: null,
  "": null,
};

const CONSENT_WORDS: Record<string, "opted_in" | "opted_out" | null> = {
  setuju: "opted_in",
  optedin: "opted_in",
  ya: "opted_in",
  bersedia: "opted_in",
  berhentiberlangganan: "opted_out",
  berhenti: "opted_out",
  optedout: "opted_out",
  tidaksetuju: "opted_out",
  tidak: "opted_out",
  stop: "opted_out",
  belumadadata: null,
  belumada: null,
  unknown: null,
  "": null,
};

function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, atau nomor seri tanggal Excel → YYYY-MM-DD. */
function parseImportDate(text: string): string | null {
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (local) {
    [d, m, y] = [Number(local[1]), Number(local[2]), Number(local[3])];
  } else if (/^\d{5}$/.test(text)) {
    // Hari sejak 30 Desember 1899 (sistem tanggal Excel).
    const date = new Date(Date.UTC(1899, 11, 30) + Number(text) * 86_400_000);
    return date.toISOString().slice(0, 10);
  } else {
    return null;
  }
  return isRealDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
}

function programMatcher(programs: ImportProgram[]) {
  const key = (s: string) => s.toLowerCase().replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
  return (text: string): { id: string } | { error: string } => {
    const wanted = key(text);
    const exact = programs.filter((p) =>
      [`${p.level} ${p.name}`, `${p.name} ${p.level}`].some((candidate) => key(candidate) === wanted),
    );
    const byName = exact.length > 0 ? exact : programs.filter((p) => key(p.name) === wanted);
    const active = byName.filter((p) => p.isActive);
    if (active.length === 1) return { id: active[0]!.id };
    if (active.length > 1) {
      const options = active.map((p) => `"${p.level} ${p.name}"`).join(" atau ");
      return { error: `"${text}" ada di lebih dari satu jenjang. Tulis ${options}.` };
    }
    if (byName.length > 0) return { error: `Program Studi "${text}" sudah nonaktif.` };
    return { error: `Program Studi "${text}" tidak dikenal. Tambahkan dulu di menu Program Studi atau perbaiki penulisannya.` };
  };
}

export function validateImportRows(
  records: ImportRecord[],
  ctx: { today: string; programs: ImportProgram[] },
): { accepted: ImportRow[]; rejected: RejectedRecord[]; duplicatesInFile: InFileDuplicate[] } {
  if (records.length > IMPORT_MAX_ROWS) {
    throw new Error(`File berisi ${records.length} baris data; maksimal ${IMPORT_MAX_ROWS} baris per impor.`);
  }
  const matchProgram = programMatcher(ctx.programs);
  const maxYear = maxCohortYear(ctx.today);
  const accepted: ImportRow[] = [];
  const rejected: RejectedRecord[] = [];
  const duplicatesInFile: InFileDuplicate[] = [];
  const firstLineByPhone = new Map<string, number>();

  for (const { line, values } of records) {
    const v = (field: ImportField) => (values[field] ?? "").trim();
    const reasons: string[] = [];
    const reject = (field: ImportField, message: string) => reasons.push(`${IMPORT_COLUMN[field]}: ${message}`);

    const phone = normalizeIndonesianMobile(v("phone"));
    if (!phone.ok) reject("phone", phoneErrorMessage(phone.reason));

    const name = v("name");
    if (name.length > NAME_MAX) reject("name", `Nama maksimal ${NAME_MAX} karakter.`);

    const typeKey = squash(v("contactType"));
    if (!(typeKey in CONTACT_TYPE_WORDS)) reject("contactType", `"${v("contactType")}" tidak dikenal. Tulis Calon Mahasiswa atau Mahasiswa Baru.`);

    let studyProgramId: string | null = null;
    if (v("studyProgram") !== "") {
      const match = matchProgram(v("studyProgram"));
      if ("error" in match) reject("studyProgram", match.error);
      else studyProgramId = match.id;
    }

    let cohortYear: number | null = null;
    const cohort = v("cohortYear").replace(/\.0+$/, "");
    if (cohort !== "") {
      const year = Number(cohort);
      if (!/^\d{4}$/.test(cohort) || year < MIN_COHORT_YEAR || year > maxYear) {
        reject("cohortYear", `Harus tahun 4 digit antara ${MIN_COHORT_YEAR} dan ${maxYear}.`);
      } else {
        cohortYear = year;
      }
    }

    const labelNames: string[] = [];
    for (const raw of v("labels").split(/[,;]/)) {
      const label = raw.trim().replace(/\s+/g, " ");
      if (label === "" || labelNames.some((l) => l.toLowerCase() === label.toLowerCase())) continue;
      if (label.length > LABEL_NAME_MAX) reject("labels", `Label "${label.slice(0, 20)}…" lebih dari ${LABEL_NAME_MAX} karakter.`);
      else labelNames.push(label);
    }

    const consentKey = squash(v("consentStatus"));
    let consentStatus: "opted_in" | "opted_out" | null = null;
    let consentAt: string | null = null;
    let consentSource: string | null = null;
    if (!(consentKey in CONSENT_WORDS)) {
      reject("consentStatus", `"${v("consentStatus")}" tidak dikenal. Tulis Setuju, Berhenti Berlangganan, atau kosongkan.`);
    } else {
      consentStatus = CONSENT_WORDS[consentKey]!;
    }
    if (consentStatus !== null) {
      const dateText = v("consentDate");
      if (dateText === "") {
        if (consentStatus === "opted_in") reject("consentDate", "Wajib diisi bila Persetujuan Setuju.");
      } else {
        const date = parseImportDate(dateText);
        if (date === null) reject("consentDate", `"${dateText}" tidak valid. Tulis 2026-11-02 atau 02/11/2026.`);
        else if (date > ctx.today) reject("consentDate", "Tanggal Persetujuan tidak boleh setelah hari ini.");
        else consentAt = startOfJakartaDay(date);
      }
      const source = v("consentSource");
      if (source.length > CONSENT_SOURCE_MAX) reject("consentSource", `Maksimal ${CONSENT_SOURCE_MAX} karakter.`);
      else if (source === "" && consentStatus === "opted_in") reject("consentSource", "Wajib diisi bila Persetujuan Setuju.");
      else consentSource = source || null;
    }

    if (reasons.length > 0 || !phone.ok) {
      rejected.push({ line, reasons });
      continue;
    }

    const firstLine = firstLineByPhone.get(phone.e164);
    if (firstLine !== undefined) {
      duplicatesInFile.push({ line, phoneE164: phone.e164, firstLine });
      continue;
    }
    firstLineByPhone.set(phone.e164, line);

    accepted.push({
      line,
      phoneE164: phone.e164,
      name: name || null,
      contactType: CONTACT_TYPE_WORDS[typeKey] ?? null,
      studyProgramId,
      cohortYear,
      labelNames,
      consentStatus,
      consentAt,
      consentSource,
    });
  }
  return { accepted, rejected, duplicatesInFile };
}

/** Memisahkan Kontak baru dari yang nomornya sudah tersimpan. */
export function classifyExisting(rows: ImportRow[], existingPhones: Set<string>): { toCreate: ImportRow[]; existing: ImportRow[] } {
  const toCreate: ImportRow[] = [];
  const existing: ImportRow[] = [];
  for (const row of rows) (existingPhones.has(row.phoneE164) ? existing : toCreate).push(row);
  return { toCreate, existing };
}

// ---------------------------------------------------------------------------------------------
// Unduhan baris ditolak

/** Sel yang diawali =, @, atau +/- yang bukan angka bisa dijalankan Excel sebagai rumus. */
function neutralize(cell: string): string {
  return /^[=@\t\r]/.test(cell) || /^[+-][^0-9\s]/.test(cell) ? `'${cell}` : cell;
}

function csvCell(cell: string): string {
  const safe = neutralize(cell);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Dokumen CSV untuk Excel: BOM UTF-8, CRLF, sel aman dari rumus. */
export function csvDocument(lines: string[][]): string {
  return "\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function rejectedRowsCsv(headers: string[], rows: { line: number; cells: string[]; reasons: string[] }[]): string {
  const lines = [["baris", ...headers, "alasan"]];
  for (const row of rows) {
    const cells = headers.map((_, i) => row.cells[i] ?? "");
    lines.push([String(row.line), ...cells, row.reasons.join("; ")]);
  }
  return csvDocument(lines);
}
