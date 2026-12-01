"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { isUuid, labelSaveErrorMessage, parseLabel } from "@/domain/contacts";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };
export type LabelFormState = { result: ActionResult | null };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidate() {
  revalidatePath("/labels");
  revalidatePath("/contacts", "layout");
}

/** Menambah label, atau mengganti namanya bila form membawa `id`. */
export async function saveLabel(_prev: LabelFormState, formData: FormData): Promise<LabelFormState> {
  await requireAdmin();
  const id = text(formData, "id");
  if (id !== "" && !isUuid(id)) return { result: { ok: false, error: "Label tidak ditemukan." } };
  const parsed = parseLabel({ name: text(formData, "name") });
  if (!parsed.ok) return { result: { ok: false, error: parsed.error } };

  const supabase = await createClient();
  if (id === "") {
    const { error } = await supabase.schema("kontak").from("labels").insert({ name: parsed.value.name });
    if (error) return { result: { ok: false, error: labelSaveErrorMessage(error) } };
  } else {
    const { data, error } = await supabase.schema("kontak").from("labels").update({ name: parsed.value.name }).eq("id", id).select("id");
    if (error) return { result: { ok: false, error: labelSaveErrorMessage(error) } };
    if (data.length === 0) return { result: { ok: false, error: "Label tidak ditemukan." } };
  }
  revalidate();
  return { result: { ok: true, message: id === "" ? `Label "${parsed.value.name}" ditambahkan.` : "Nama label diganti." } };
}

export async function deleteLabel(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return { ok: false, error: "Label tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kontak").from("labels").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "Label gagal dihapus. Coba lagi." };
  if (data.length === 0) return { ok: false, error: "Label tidak ditemukan." };
  revalidate();
  return { ok: true, message: "Label dihapus. Kontaknya tidak ikut terhapus." };
}
