"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { isUuid, parseStudyProgram, studyProgramSaveErrorMessage } from "@/domain/contacts";

const AI_DESCRIPTION_MAX = 2000;

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };
export type StudyProgramFormState = { result: ActionResult | null };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Menambah Program Studi baru, atau mengubahnya bila form membawa `id`. */
export async function saveStudyProgram(_prev: StudyProgramFormState, formData: FormData): Promise<StudyProgramFormState> {
  await requireAdmin();
  const id = text(formData, "id");
  if (id !== "" && !isUuid(id)) return { result: { ok: false, error: "Program Studi tidak ditemukan." } };
  const parsed = parseStudyProgram({ name: text(formData, "name"), level: text(formData, "level"), faculty: text(formData, "faculty") });
  if (!parsed.ok) return { result: { ok: false, error: parsed.error } };

  const aiDescription = text(formData, "ai_description").trim();
  if (aiDescription.length > AI_DESCRIPTION_MAX) return { result: { ok: false, error: `Deskripsi untuk AI paling panjang ${AI_DESCRIPTION_MAX.toLocaleString("id-ID")} karakter.` } };

  const supabase = await createClient();
  const { name, level, faculty } = parsed.value;
  if (id === "") {
    const { error } = await supabase.schema("kontak").from("study_programs").insert({ name, level, faculty, ai_description: aiDescription });
    if (error) return { result: { ok: false, error: studyProgramSaveErrorMessage(error) } };
  } else {
    const { data, error } = await supabase.schema("kontak").from("study_programs").update({ name, level, faculty, ai_description: aiDescription }).eq("id", id).select("id");
    if (error) return { result: { ok: false, error: studyProgramSaveErrorMessage(error) } };
    if (data.length === 0) return { result: { ok: false, error: "Program Studi tidak ditemukan." } };
  }
  revalidatePath("/knowledge");
  revalidatePath("/contacts", "layout");
  return { result: { ok: true, message: id === "" ? `${level} ${name} ditambahkan.` : "Perubahan disimpan." } };
}

export async function setStudyProgramActive(id: string, isActive: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return { ok: false, error: "Program Studi tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kontak").from("study_programs").update({ is_active: isActive }).eq("id", id).select("id");
  if (error) return { ok: false, error: "Perubahan gagal disimpan. Coba lagi." };
  if (data.length === 0) return { ok: false, error: "Program Studi tidak ditemukan." };
  revalidatePath("/knowledge");
  revalidatePath("/contacts", "layout");
  return { ok: true, message: isActive ? "Program Studi diaktifkan lagi." : "Program Studi dinonaktifkan. Kontak lama tetap menampilkannya." };
}
