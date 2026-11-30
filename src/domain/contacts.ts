import { normalizeIndonesianMobile, type PhoneRejectReason } from "./phone";
import { jakartaDate, startOfJakartaDay } from "./jakarta-date";
import type { Role } from "./users";

// ---------------------------------------------------------------------------------------------
// Kosakata (lihat GLOSSARY.md). Nilai disimpan di database; label tampil di UI.

export const CONTACT_TYPES = ["calon_mahasiswa", "mahasiswa_baru", "unknown"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];
export const CONTACT_TYPE_LABEL: Record<ContactType, string> = {
  calon_mahasiswa: "Calon Mahasiswa",
  mahasiswa_baru: "Mahasiswa Baru",
  unknown: "Belum diketahui",
};

export const CONSENT_STATUSES = ["opted_in", "opted_out", "unknown"] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];
export const CONSENT_LABEL: Record<ConsentStatus, string> = {
  opted_in: "Setuju",
  opted_out: "Berhenti Berlangganan",
  unknown: "Belum ada data",
};

export const STUDY_PROGRAM_LEVELS = ["D3", "D4", "S1", "S2", "S3", "Profesi"] as const;
export type StudyProgramLevel = (typeof STUDY_PROGRAM_LEVELS)[number];

export const CONTACT_SOURCE_LABEL: Record<"import" | "manual" | "inbound", string> = {
  import: "Impor",
  manual: "Ditambah manual",
  inbound: "Pesan masuk",
};

/** Saran sumber Persetujuan di form; pengguna tetap boleh menulis sumber lain. */
export const CONSENT_SOURCE_SUGGESTIONS = [
  "Formulir PMB online",
  "Pameran pendidikan",
  "Kunjungan sekolah",
  "Pesan WhatsApp dari Kontak",
  "Data penerimaan mahasiswa baru",
];

export const MIN_COHORT_YEAR = 2000;
export const NAME_MAX = 120;
export const CONSENT_SOURCE_MAX = 200;

/** Nilai dari database ke tipe domain; nilai tak dikenal dianggap paling aman ("unknown"). */
export function asConsentStatus(value: string): ConsentStatus {
  return value === "opted_in" || value === "opted_out" ? value : "unknown";
}

export function asContactType(value: string): ContactType {
  return value === "calon_mahasiswa" || value === "mahasiswa_baru" ? value : "unknown";
}

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

// ---------------------------------------------------------------------------------------------
// Nomor

const PHONE_MESSAGES: Record<PhoneRejectReason, string> = {
  kosong: "Isi nomor WhatsApp.",
  karakter_tidak_valid: "Nomor hanya boleh berisi angka, spasi, tanda +, -, titik, atau kurung.",
  bukan_nomor_indonesia: "Hanya nomor Indonesia (+62) yang bisa dipakai.",
  bukan_nomor_seluler: "Nomor itu bukan nomor seluler. Nomor WhatsApp Indonesia diawali 08 atau +628.",
  panjang_tidak_valid: "Panjang nomor tidak sesuai nomor seluler Indonesia (10–13 digit dengan awalan 0).",
};

export function phoneErrorMessage(reason: PhoneRejectReason): string {
  return PHONE_MESSAGES[reason];
}

/** +6281234567890 → "+62 812-3456-7890". */
export function formatPhone(e164: string): string {
  const national = e164.replace(/^\+62/, "");
  const groups = [national.slice(0, 3), national.slice(3, 7), national.slice(7)].filter(Boolean);
  return `+62 ${groups.join("-")}`;
}

// ---------------------------------------------------------------------------------------------
// Form Kontak

export type ContactFormRaw = {
  name: string;
  phone: string;
  contactType: string;
  studyProgramId: string;
  cohortYear: string;
  labelIds: string[];
  consentStatus: string;
  /** YYYY-MM-DD (WIB) dari input tanggal. */
  consentDate: string;
  consentSource: string;
};

export type ContactInput = {
  name: string;
  phoneE164: string;
  contactType: ContactType;
  studyProgramId: string | null;
  cohortYear: number | null;
  labelIds: string[];
  consentStatus: ConsentStatus;
  /** Awal hari WIB, atau null (Berhenti Berlangganan tanpa tanggal diisi sistem). */
  consentAt: string | null;
  consentSource: string | null;
};

export type ContactField = keyof ContactFormRaw;
export type ContactFormResult =
  | { ok: true; value: ContactInput }
  | { ok: false; errors: Partial<Record<ContactField, string>> };

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Batas atas Angkatan: dua tahun setelah tahun ini (untuk Calon Mahasiswa). */
export function maxCohortYear(today: string): number {
  return Number(today.slice(0, 4)) + 2;
}

export function parseContactForm(raw: ContactFormRaw, ctx: { today: string }): ContactFormResult {
  const errors: Partial<Record<ContactField, string>> = {};

  const name = raw.name.trim();
  if (name.length > NAME_MAX) errors.name = `Nama maksimal ${NAME_MAX} karakter.`;

  const phone = normalizeIndonesianMobile(raw.phone);
  if (!phone.ok) errors.phone = phoneErrorMessage(phone.reason);

  const contactType = raw.contactType.trim();
  if (!isOneOf(CONTACT_TYPES, contactType)) errors.contactType = "Pilih jenis Kontak.";

  const studyProgramId = raw.studyProgramId.trim() || null;
  if (studyProgramId !== null && !isUuid(studyProgramId)) errors.studyProgramId = "Pilih Program Studi dari daftar.";

  const cohortText = raw.cohortYear.trim();
  let cohortYear: number | null = null;
  if (cohortText !== "") {
    const max = maxCohortYear(ctx.today);
    const year = Number(cohortText);
    if (!/^\d{4}$/.test(cohortText) || year < MIN_COHORT_YEAR || year > max) {
      errors.cohortYear = `Angkatan harus tahun 4 digit antara ${MIN_COHORT_YEAR} dan ${max}.`;
    } else {
      cohortYear = year;
    }
  }

  const labelIds = [...new Set(raw.labelIds.map((id) => id.trim()).filter(Boolean))];
  if (labelIds.some((id) => !isUuid(id))) errors.labelIds = "Label tidak valid. Muat ulang halaman.";

  const consentStatus = raw.consentStatus.trim();
  let consentAt: string | null = null;
  let consentSource: string | null = null;
  if (!isOneOf(CONSENT_STATUSES, consentStatus)) {
    errors.consentStatus = "Pilih status Persetujuan.";
  } else if (consentStatus !== "unknown") {
    const date = raw.consentDate.trim();
    if (date === "") {
      if (consentStatus === "opted_in") errors.consentDate = "Isi tanggal Persetujuan.";
    } else if (!isRealDate(date)) {
      errors.consentDate = "Tanggal tidak valid.";
    } else if (date > ctx.today) {
      errors.consentDate = "Tanggal Persetujuan tidak boleh setelah hari ini.";
    } else {
      consentAt = startOfJakartaDay(date);
    }

    const source = raw.consentSource.trim();
    if (source.length > CONSENT_SOURCE_MAX) {
      errors.consentSource = `Sumber maksimal ${CONSENT_SOURCE_MAX} karakter.`;
    } else if (source === "") {
      if (consentStatus === "opted_in") errors.consentSource = "Isi dari mana Persetujuan diperoleh.";
    } else {
      consentSource = source;
    }
  }

  if (Object.keys(errors).length > 0 || !phone.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      phoneE164: phone.e164,
      contactType: contactType as ContactType,
      studyProgramId,
      cohortYear,
      labelIds,
      consentStatus: consentStatus as ConsentStatus,
      consentAt,
      consentSource,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Persetujuan

const ONLY_ADMIN_OPT_IN = "Hanya Admin yang bisa mencatat Persetujuan Setuju.";
const ONLY_ADMIN_LEAVE_OPT_OUT = "Hanya Admin yang bisa mengubah status Berhenti Berlangganan.";
const OPT_OUT_ONLY_TO_OPT_IN = "Berhenti Berlangganan hanya bisa diubah menjadi Setuju, dengan tanggal dan sumber izin.";

/**
 * Aturan yang sama dengan trigger `guard_contact_change` di database, untuk pesan yang lebih cepat di form.
 * Database tetap penentu akhir. `previous` null berarti Kontak baru.
 */
export function consentRuleError(input: { role: Role; previous: ConsentStatus | null; next: ConsentStatus }): string | null {
  const { role, previous, next } = input;
  if (previous === "opted_out" && next !== "opted_out") {
    if (role !== "admin") return ONLY_ADMIN_LEAVE_OPT_OUT;
    if (next !== "opted_in") return OPT_OUT_ONLY_TO_OPT_IN;
  }
  if (next === "opted_in" && previous !== "opted_in" && role !== "admin") return ONLY_ADMIN_OPT_IN;
  return null;
}

type ConsentFields = { consentStatus: ConsentStatus; consentAt: string | null; consentSource: string | null };

/**
 * Apakah isi form mengubah Persetujuan yang tersimpan? Tanggal dibandingkan per hari WIB, karena form hanya
 * berisi tanggal. Tanpa ini, menyimpan ulang form akan mencatat riwayat Persetujuan palsu.
 */
export function consentFieldsChanged(stored: ConsentFields, input: ConsentFields): boolean {
  if (stored.consentStatus !== input.consentStatus) return true;
  if ((stored.consentSource ?? "") !== (input.consentSource ?? "")) return true;
  if (input.consentAt === null) {
    return !(stored.consentAt === null || input.consentStatus === "opted_out");
  }
  if (stored.consentAt === null) return true;
  return jakartaDate(stored.consentAt) !== jakartaDate(input.consentAt);
}

// ---------------------------------------------------------------------------------------------
// Error dari database

const CONSENT_RULE_MESSAGES = [
  ONLY_ADMIN_OPT_IN,
  ONLY_ADMIN_LEAVE_OPT_OUT,
  OPT_OUT_ONLY_TO_OPT_IN,
  "Tanggal Persetujuan tidak boleh di masa depan.",
];
const INACTIVE_PROGRAM_MESSAGE = "Program Studi itu sudah nonaktif atau tidak ada. Pilih Program Studi lain.";

export const DUPLICATE_PHONE_MESSAGE = "Nomor itu sudah dipakai Kontak lain.";

/** Menerjemahkan error database menjadi pesan dan kolom form tempat pesan itu tampil (null = di atas form). */
export function contactSaveError(error: { code?: string; message: string }): { field: ContactField | null; message: string } {
  if (error.code === "P0001" && CONSENT_RULE_MESSAGES.includes(error.message)) return { field: "consentStatus", message: error.message };
  if (error.code === "P0001" && error.message === INACTIVE_PROGRAM_MESSAGE) return { field: "studyProgramId", message: error.message };
  if (error.code === "23505") return { field: "phone", message: DUPLICATE_PHONE_MESSAGE };
  if (error.code === "23514" && error.message.includes("contacts_consent_complete")) {
    return { field: "consentStatus", message: "Persetujuan Setuju wajib punya tanggal dan sumber." };
  }
  return { field: null, message: "Kontak gagal disimpan. Coba lagi." };
}

// ---------------------------------------------------------------------------------------------
// Program Studi & Label

export type StudyProgramInput = { name: string; level: StudyProgramLevel; faculty: string };

export function parseStudyProgram(raw: { name: string; level: string; faculty: string }):
  | { ok: true; value: StudyProgramInput }
  | { ok: false; error: string } {
  const name = raw.name.trim();
  const faculty = raw.faculty.trim();
  const level = raw.level.trim();
  if (name === "") return { ok: false, error: "Isi nama Program Studi." };
  if (name.length > 120) return { ok: false, error: "Nama Program Studi maksimal 120 karakter." };
  if (!isOneOf(STUDY_PROGRAM_LEVELS, level)) return { ok: false, error: "Pilih jenjang." };
  if (faculty.length > 120) return { ok: false, error: "Nama fakultas maksimal 120 karakter." };
  return { ok: true, value: { name, level, faculty } };
}

export function studyProgramSaveErrorMessage(error: { code?: string }): string {
  if (error.code === "23505") return "Program Studi dengan nama dan jenjang itu sudah ada.";
  return "Program Studi gagal disimpan. Coba lagi.";
}

export function parseLabel(raw: { name: string }): { ok: true; value: { name: string } } | { ok: false; error: string } {
  const name = raw.name.trim();
  if (name === "") return { ok: false, error: "Isi nama label." };
  if (name.length > 40) return { ok: false, error: "Nama label maksimal 40 karakter." };
  return { ok: true, value: { name } };
}

export function labelSaveErrorMessage(error: { code?: string }): string {
  if (error.code === "23505") return "Label dengan nama itu sudah ada.";
  return "Label gagal disimpan. Coba lagi.";
}
