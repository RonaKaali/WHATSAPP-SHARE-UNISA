"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { isUuid } from "@/domain/contacts";
import { FAQ_CATEGORIES } from "@/domain/ai";
import type { ActionResult } from "./actions";

export type KbFormState = { result: ActionResult | null; submitted?: Record<string, string | boolean> };

const text = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
};
const submitted = (formData: FormData): Record<string, string | boolean> => {
  const out: Record<string, string | boolean> = { is_active: formData.get("is_active") === "on" };
  for (const key of ["category", "question", "answer", "title", "body"]) out[key] = text(formData, key);
  return out;
};
const required = (label: string, max: number) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} paling panjang ${max.toLocaleString("id-ID")} karakter.`);

const faqSchema = z.object({
  category: z.enum(FAQ_CATEGORIES, { message: "Pilih kategori." }),
  question: required("Pertanyaan", 500),
  answer: required("Jawaban", 4000),
  is_active: z.boolean(),
});
const noteSchema = z.object({ title: required("Judul", 200), body: required("Isi catatan", 8000), is_active: z.boolean() });

function done(path: string, created: boolean): KbFormState {
  revalidatePath(path);
  return { result: { ok: true, message: created ? "Ditambahkan. AI langsung memakainya." : "Perubahan disimpan." } };
}

/** Tambah FAQ, atau ubah bila form membawa `id`. */
export async function saveFaq(_prev: KbFormState, formData: FormData): Promise<KbFormState> {
  await requireAdmin();
  const id = text(formData, "id");
  if (id !== "" && !isUuid(id)) return { result: { ok: false, error: "FAQ tidak ditemukan." } };
  const parsed = faqSchema.safeParse({ category: text(formData, "category"), question: text(formData, "question"), answer: text(formData, "answer"), is_active: formData.get("is_active") === "on" });
  if (!parsed.success) return { result: { ok: false, error: parsed.error.issues[0]?.message ?? "Isian tidak valid." }, submitted: submitted(formData) };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.schema("sistem").from("faqs").update(parsed.data).eq("id", id).select("id")
    : await supabase.schema("sistem").from("faqs").insert(parsed.data).select("id");
  if (error) return { result: { ok: false, error: "FAQ gagal disimpan. Coba lagi." }, submitted: submitted(formData) };
  if (!data?.length) return { result: { ok: false, error: "FAQ tidak ditemukan." } };
  return done("/knowledge/faq", id === "");
}

/** Tambah catatan informasi, atau ubah bila form membawa `id`. */
export async function saveNote(_prev: KbFormState, formData: FormData): Promise<KbFormState> {
  await requireAdmin();
  const id = text(formData, "id");
  if (id !== "" && !isUuid(id)) return { result: { ok: false, error: "Catatan tidak ditemukan." } };
  const parsed = noteSchema.safeParse({ title: text(formData, "title"), body: text(formData, "body"), is_active: formData.get("is_active") === "on" });
  if (!parsed.success) return { result: { ok: false, error: parsed.error.issues[0]?.message ?? "Isian tidak valid." }, submitted: submitted(formData) };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.schema("sistem").from("knowledge_notes").update(parsed.data).eq("id", id).select("id")
    : await supabase.schema("sistem").from("knowledge_notes").insert(parsed.data).select("id");
  if (error) return { result: { ok: false, error: "Catatan gagal disimpan. Coba lagi." }, submitted: submitted(formData) };
  if (!data?.length) return { result: { ok: false, error: "Catatan tidak ditemukan." } };
  return done("/knowledge/catatan", id === "");
}

type Kind = "faq" | "note";
const TABLE = { faq: "faqs", note: "knowledge_notes" } as const;
const PATH = { faq: "/knowledge/faq", note: "/knowledge/catatan" } as const;
const NAME = { faq: "FAQ", note: "Catatan" } as const;

export async function setKbItemActive(kind: Kind, id: string, isActive: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return { ok: false, error: `${NAME[kind]} tidak ditemukan.` };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from(TABLE[kind]).update({ is_active: isActive }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "Perubahan gagal disimpan. Coba lagi." };
  revalidatePath(PATH[kind]);
  return { ok: true, message: isActive ? `${NAME[kind]} diaktifkan. AI memakainya lagi.` : `${NAME[kind]} dinonaktifkan. AI tidak memakainya lagi.` };
}

export async function deleteKbItem(kind: Kind, id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(id)) return { ok: false, error: `${NAME[kind]} tidak ditemukan.` };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from(TABLE[kind]).delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: `${NAME[kind]} gagal dihapus. Coba lagi.` };
  revalidatePath(PATH[kind]);
  return { ok: true, message: `${NAME[kind]} dihapus.` };
}
