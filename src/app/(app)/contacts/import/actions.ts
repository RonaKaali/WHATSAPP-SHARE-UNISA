"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/current-user";
import { analyzeImport, parseRecords, saveImport, type ImportPreviewRow, type ImportSaveResult } from "@/server/contacts/import";
import type { InFileDuplicate, RejectedRecord } from "@/domain/contact-import";

export type ImportPreview =
  | { ok: true; toCreate: ImportPreviewRow[]; existing: ImportPreviewRow[]; rejected: RejectedRecord[]; duplicatesInFile: InFileDuplicate[] }
  | { ok: false; message: string };

export type ImportResult = (ImportSaveResult & { ok: true; rejected: RejectedRecord[]; duplicatesInFile: number }) | { ok: false; message: string };

const NOT_ADMIN = "Hanya Admin yang bisa mengimpor Kontak.";
const BAD_DATA = "Data file tidak terbaca. Unggah ulang file.";

export async function checkImport(input: unknown): Promise<ImportPreview> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, message: NOT_ADMIN };
  const records = parseRecords(input);
  if (!records) return { ok: false, message: BAD_DATA };
  try {
    const { toCreate, existing, rejected, duplicatesInFile } = await analyzeImport(records);
    return { ok: true, toCreate, existing, rejected, duplicatesInFile };
  } catch {
    return { ok: false, message: "Data gagal diperiksa. Coba lagi." };
  }
}

/** Memeriksa ulang di server (data bisa berubah sejak pratinjau), lalu menyimpan dalam satu transaksi. */
export async function runImport(input: unknown, updateExisting: boolean): Promise<ImportResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, message: NOT_ADMIN };
  const records = parseRecords(input);
  if (!records) return { ok: false, message: BAD_DATA };
  try {
    const analysis = await analyzeImport(records);
    if (analysis.accepted.length === 0) return { ok: false, message: "Tidak ada baris yang bisa disimpan." };
    const saved = await saveImport(analysis.accepted, updateExisting === true);
    if (!saved.ok) return saved;
    revalidatePath("/contacts");
    revalidatePath("/labels");
    revalidatePath("/dashboard");
    return {
      ...saved,
      skipped: saved.skipped + analysis.duplicatesInFile.length,
      rejected: analysis.rejected,
      duplicatesInFile: analysis.duplicatesInFile.length,
    };
  } catch {
    return { ok: false, message: "Impor gagal. Tidak ada Kontak yang tersimpan. Coba lagi." };
  }
}
