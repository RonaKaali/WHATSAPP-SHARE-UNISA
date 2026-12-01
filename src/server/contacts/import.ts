import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { systemClock } from "@/server/adapters/clock";
import { jakartaDate } from "@/domain/jakarta-date";
import {
  IMPORT_FIELDS,
  IMPORT_MAX_ROWS,
  classifyExisting,
  validateImportRows,
  type ImportRecord,
  type ImportRow,
  type InFileDuplicate,
  type RejectedRecord,
} from "@/domain/contact-import";

/** Data dari browser tidak dipercaya: bentuknya diperiksa sebelum divalidasi per baris. */
const recordsSchema = z
  .array(
    z.object({
      line: z.number().int().min(2).max(1_000_000),
      values: z.partialRecord(z.enum(IMPORT_FIELDS), z.string().max(1000)),
    }),
  )
  .max(IMPORT_MAX_ROWS);

export function parseRecords(input: unknown): ImportRecord[] | null {
  const parsed = recordsSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export type ImportPreviewRow = { line: number; phoneE164: string; name: string | null; existingName?: string };

export type ImportAnalysis = {
  toCreate: ImportPreviewRow[];
  existing: ImportPreviewRow[];
  rejected: RejectedRecord[];
  duplicatesInFile: InFileDuplicate[];
  /** Baris valid (baru dan sudah ada), untuk disimpan. */
  accepted: ImportRow[];
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function existingContacts(supabase: Supabase, phones: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let i = 0; i < phones.length; i += 300) {
    const { data, error } = await supabase.schema("kontak").from("contacts").select("phone_e164, name").in("phone_e164", phones.slice(i, i + 300));
    if (error) throw new Error("Data Kontak gagal diperiksa.");
    for (const c of data) found.set(c.phone_e164, c.name);
  }
  return found;
}

export async function analyzeImport(records: ImportRecord[]): Promise<ImportAnalysis> {
  const supabase = await createClient();
  const { data: programs, error } = await supabase.schema("kontak").from("study_programs").select("id, name, level, is_active");
  if (error) throw new Error("Daftar Program Studi gagal dimuat.");

  const { accepted, rejected, duplicatesInFile } = validateImportRows(records, {
    today: jakartaDate(systemClock.now()),
    programs: programs.map((p) => ({ id: p.id, name: p.name, level: p.level, isActive: p.is_active })),
  });
  const existingNames = await existingContacts(supabase, accepted.map((r) => r.phoneE164));
  const { toCreate, existing } = classifyExisting(accepted, new Set(existingNames.keys()));
  const preview = (r: ImportRow): ImportPreviewRow => ({ line: r.line, phoneE164: r.phoneE164, name: r.name });

  return {
    toCreate: toCreate.map(preview),
    existing: existing.map((r) => ({ ...preview(r), existingName: existingNames.get(r.phoneE164) ?? "" })),
    rejected,
    duplicatesInFile,
    accepted,
  };
}

export type ImportSaveResult =
  | { ok: true; created: number; updated: number; skipped: number; labelsCreated: number }
  | { ok: false; message: string };

const resultSchema = z.object({
  created: z.number(),
  updated: z.number(),
  skipped: z.number(),
  labels_created: z.number(),
});

/** Menyimpan semua baris valid dalam satu transaksi (fungsi `import_contacts`). */
export async function saveImport(rows: ImportRow[], updateExisting: boolean): Promise<ImportSaveResult> {
  const supabase = await createClient();
  const payload = rows.map((r) => ({
    phone_e164: r.phoneE164,
    name: r.name,
    contact_type: r.contactType,
    study_program_id: r.studyProgramId,
    cohort_year: r.cohortYear,
    labels: r.labelNames,
    consent_status: r.consentStatus,
    consent_at: r.consentAt,
    consent_source: r.consentSource,
  }));
  const { data, error } = await supabase.schema("kontak").rpc("import_contacts", { p_rows: payload, p_update_existing: updateExisting });
  if (error) return { ok: false, message: importErrorMessage(error) };
  const parsed = resultSchema.safeParse(data);
  if (!parsed.success) return { ok: false, message: "Impor selesai, tetapi hasilnya tidak terbaca. Periksa daftar Kontak." };
  const r = parsed.data;
  return { ok: true, created: r.created, updated: r.updated, skipped: r.skipped, labelsCreated: r.labels_created };
}

function importErrorMessage(error: { code?: string; message: string }): string {
  const nothingSaved = "Tidak ada Kontak yang tersimpan.";
  if (error.code === "42501") return `Hanya Admin yang bisa mengimpor Kontak. ${nothingSaved}`;
  if (error.code === "23505") return `Ada nomor yang baru saja ditambahkan pengguna lain. ${nothingSaved} Periksa ulang file, lalu simpan lagi.`;
  if (error.code === "P0001") return `${error.message} ${nothingSaved} Periksa ulang file, lalu simpan lagi.`;
  return `Impor gagal. ${nothingSaved} Coba lagi.`;
}
