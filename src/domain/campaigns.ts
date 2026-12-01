/**
 * Kampanye: kosakata, Filter Audiens, pemetaan variabel Template, dan syarat sebelum dikirim.
 * Evaluasi Filter Audiens & aturan Persetujuan berjalan di database (campaign_audience_preview).
 */
import { z } from "zod";
import { CONTACT_TYPES } from "./contacts";
import { normalizeIndonesianMobile } from "./phone";
import { TEMPLATE_PARAM_MAX } from "./templates";

export const CAMPAIGN_KINDS = ["promosi", "informasi"] as const;
export type CampaignKind = (typeof CAMPAIGN_KINDS)[number];
export const CAMPAIGN_KIND_LABEL: Record<CampaignKind, string> = {
  promosi: "Kampanye Promosi",
  informasi: "Kampanye Informasi",
};
export const CAMPAIGN_KIND_HINT: Record<CampaignKind, string> = {
  promosi: "Untuk Calon Mahasiswa. Hanya dikirim ke Kontak yang Setuju menerima promosi.",
  informasi: "Untuk Mahasiswa Baru. Dikirim ke semua Kontak kecuali yang Berhenti Berlangganan.",
};

export const CAMPAIGN_STATUSES = ["draft", "scheduled", "running", "paused", "completed", "cancelled"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: "Draft",
  scheduled: "Terjadwal",
  running: "Sedang dikirim",
  paused: "Dijeda",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function asCampaignKind(value: string): CampaignKind {
  return value === "informasi" ? "informasi" : "promosi";
}
export function asCampaignStatus(value: string): CampaignStatus {
  return (CAMPAIGN_STATUSES as readonly string[]).includes(value) ? (value as CampaignStatus) : "draft";
}

export const CAMPAIGN_NAME_MAX = 120;
export const CAMPAIGN_BRIEF_MAX = 4000;
export const TEST_NUMBERS_MAX = 5;

// ---------------------------------------------------------------------------------------------
// Filter Audiens: AND antar kriteria, OR di dalam satu kriteria. Kriteria kosong diabaikan.

const uuid = z.uuid();
export const audienceFilterSchema = z.object({
  contact_types: z.array(z.enum(CONTACT_TYPES)).max(3).default([]),
  study_program_ids: z.array(uuid).max(100).default([]),
  cohort_years: z.array(z.number().int().min(2000).max(2100)).max(50).default([]),
  label_ids: z.array(uuid).max(200).default([]),
  contact_ids: z.array(uuid).max(500).default([]),
});
export type AudienceFilter = z.infer<typeof audienceFilterSchema>;

export const EMPTY_FILTER: AudienceFilter = { contact_types: [], study_program_ids: [], cohort_years: [], label_ids: [], contact_ids: [] };

/** Nilai dari database atau form; data rusak dianggap filter kosong pada bagian yang rusak. */
export function parseAudienceFilter(value: unknown): AudienceFilter {
  const parsed = audienceFilterSchema.safeParse(value ?? {});
  if (parsed.success) return dedupeFilter(parsed.data);
  return EMPTY_FILTER;
}

function dedupeFilter(f: AudienceFilter): AudienceFilter {
  return {
    contact_types: [...new Set(f.contact_types)],
    study_program_ids: [...new Set(f.study_program_ids)],
    cohort_years: [...new Set(f.cohort_years)].sort((a, b) => b - a),
    label_ids: [...new Set(f.label_ids)],
    contact_ids: [...new Set(f.contact_ids)],
  };
}

export function isFilterEmpty(f: AudienceFilter): boolean {
  return Object.values(f).every((list) => list.length === 0);
}

export const EXCLUSION_LABEL = {
  opted_out: "Berhenti Berlangganan",
  no_consent: "Belum ada Persetujuan",
} as const;

export type AudienceSummary = {
  matched: number;
  eligible: number;
  excluded: { opted_out: number; no_consent: number };
  sample: SampleContact[];
};
export type SampleContact = {
  id: string;
  name: string;
  phone_e164: string;
  contact_type: string;
  cohort_year: number | null;
  study_program: string | null;
};

// ---------------------------------------------------------------------------------------------
// Pemetaan variabel Template: {{n}} → data Kontak (dengan teks pengganti) atau teks tetap.

export const MAPPING_SOURCES = ["name", "study_program", "cohort_year", "fixed"] as const;
export type MappingSource = (typeof MAPPING_SOURCES)[number];
export const MAPPING_SOURCE_LABEL: Record<MappingSource, string> = {
  name: "Nama Kontak",
  study_program: "Program Studi",
  cohort_year: "Angkatan",
  fixed: "Teks tetap",
};
/** Penjelasan kapan teks pengganti dipakai. */
export const FALLBACK_HINT: Record<Exclude<MappingSource, "fixed">, string> = {
  name: "Dipakai bila nama Kontak kosong.",
  study_program: "Dipakai bila Kontak belum punya Program Studi.",
  cohort_year: "Dipakai bila Angkatan Kontak kosong.",
};
/** Teks pengganti yang disarankan saat sumber dipilih. */
export const FALLBACK_SUGGESTION: Record<Exclude<MappingSource, "fixed">, string> = {
  name: "Sahabat UNISA",
  study_program: "pilihan Anda",
  cohort_year: "baru",
};

export type VariableMapping = { source: MappingSource; value: string; fallback: string };

const mappingItemSchema = z.object({
  source: z.enum(MAPPING_SOURCES).catch("name"),
  value: z.string().catch(""),
  fallback: z.string().catch(""),
});

/** Pemetaan tersimpan, dipotong/diisi sesuai jumlah variabel Template. */
export function parseVariableMapping(value: unknown, variableCount: number): VariableMapping[] {
  const list = Array.isArray(value) ? value : [];
  return Array.from({ length: variableCount }, (_, i) => {
    const parsed = mappingItemSchema.safeParse(list[i] ?? {});
    return parsed.success ? parsed.data : { source: "name" as const, value: "", fallback: "" };
  });
}

/** Aturan WhatsApp untuk isian variabel: tidak kosong, tanpa baris baru/tab, maks. 4 spasi berturut-turut. */
function paramTextError(text: string): string | null {
  if (text.trim() === "") return "kosong";
  if (text.length > TEMPLATE_PARAM_MAX) return "terlalu panjang";
  if (/[\n\t]| {5,}/.test(text)) return "berisi baris baru, tab, atau lebih dari 4 spasi berturut-turut";
  return null;
}

/** Kesalahan per variabel (index = {{n}} − 1); null bila variabel itu sudah lengkap. */
export function mappingErrors(mapping: readonly VariableMapping[], variableCount: number): (string | null)[] {
  return Array.from({ length: variableCount }, (_, i) => {
    const m = mapping[i];
    if (!m) return "Pilih isian untuk variabel ini.";
    if (m.source === "fixed") {
      const e = paramTextError(m.value);
      return e ? `Teks tetap ${e}.` : null;
    }
    const e = paramTextError(m.fallback);
    return e ? `Teks pengganti ${e}. Teks ini dipakai bila data Kontak kosong.` : null;
  });
}

export type MappingContact = { name: string; studyProgram: string | null; cohortYear: number | null };

/** Isian {{1}}…{{n}} untuk satu Kontak. Data Kontak kosong → teks pengganti. */
export function resolveParams(mapping: readonly VariableMapping[], contact: MappingContact): string[] {
  return mapping.map((m) => {
    if (m.source === "fixed") return m.value.trim();
    const raw = m.source === "name" ? contact.name : m.source === "study_program" ? contact.studyProgram : contact.cohortYear;
    const text = raw === null || raw === undefined ? "" : String(raw).replace(/\s+/g, " ").trim();
    return text === "" ? m.fallback.trim() : text;
  });
}

// ---------------------------------------------------------------------------------------------
// Syarat kirim & peringatan.

export type CampaignCheckInput = {
  name: string;
  template: { available: boolean; variableCount: number; category: string | null } | null;
  mapping: readonly VariableMapping[];
  eligible: number;
};

/** Alasan Kampanye belum bisa dikirim; kosong berarti siap. */
export function sendBlockers(c: CampaignCheckInput): string[] {
  const blockers: string[] = [];
  if (c.name.trim() === "") blockers.push("Nama Kampanye belum diisi.");
  if (!c.template) blockers.push("Template belum dipilih.");
  else if (!c.template.available) blockers.push("Template ini tidak lagi disetujui atau sudah dihapus di Kirimdev. Pilih Template lain.");
  else if (mappingErrors(c.mapping, c.template.variableCount).some((e) => e !== null)) blockers.push("Isian variabel Template belum lengkap.");
  if (c.eligible === 0) blockers.push("Belum ada penerima. Ubah Filter Audiens atau lengkapi Persetujuan Kontak.");
  return blockers;
}

export function campaignWarnings(c: { kind: CampaignKind; eligible: number; dailyRecipientWarning: number; templateCategory: string | null }): string[] {
  const warnings: string[] = [];
  if (c.eligible > c.dailyRecipientWarning) {
    warnings.push(
      `Penerima (${c.eligible.toLocaleString("id-ID")}) melebihi batas harian yang diatur (${c.dailyRecipientWarning.toLocaleString("id-ID")}). ` +
        "WhatsApp bisa menolak sebagian pesan. Pertimbangkan membagi Kampanye.",
    );
  }
  if (c.kind === "informasi" && c.templateCategory?.toUpperCase() === "MARKETING") {
    warnings.push(
      "Kampanye Informasi ini memakai Template kategori Marketing. Biayanya lebih mahal, dan WhatsApp memperlakukannya sebagai promosi: Kontak yang menolak promosi di WhatsApp tidak akan menerimanya.",
    );
  }
  return warnings;
}

// ---------------------------------------------------------------------------------------------
// Kirim Uji: 1–5 nomor internal.

export function parseTestNumbers(input: string): { ok: true; numbers: string[] } | { ok: false; error: string } {
  const parts = input
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: "Isi minimal satu nomor WhatsApp internal." };
  const numbers: string[] = [];
  for (const p of parts) {
    const n = normalizeIndonesianMobile(p);
    if (!n.ok) return { ok: false, error: `Nomor ${p} bukan nomor seluler Indonesia yang valid.` };
    if (!numbers.includes(n.e164)) numbers.push(n.e164);
  }
  if (numbers.length > TEST_NUMBERS_MAX) return { ok: false, error: `Kirim Uji paling banyak ke ${TEST_NUMBERS_MAX} nomor.` };
  return { ok: true, numbers };
}
