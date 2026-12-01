"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import { formatPhone, isUuid } from "@/domain/contacts";
import {
  CAMPAIGN_BRIEF_MAX,
  CAMPAIGN_KINDS,
  CAMPAIGN_NAME_MAX,
  MAPPING_SOURCES,
  audienceFilterSchema,
  mappingErrors,
  parseAudienceFilter,
  parseTestNumbers,
  parseVariableMapping,
  resolveParams,
  type AudienceSummary,
} from "@/domain/campaigns";
import { sendErrorText } from "@/domain/message-status";

const NOT_ADMIN = "Hanya Admin yang bisa menyusun Kampanye.";

async function adminOnly(): Promise<string | null> {
  const user = await getCurrentUser();
  return user.role === "admin" ? null : NOT_ADMIN;
}

const draftSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().max(CAMPAIGN_NAME_MAX, `Nama paling panjang ${CAMPAIGN_NAME_MAX} karakter.`),
  kind: z.enum(CAMPAIGN_KINDS),
  templateId: z.uuid().nullable(),
  mapping: z.array(z.object({ source: z.enum(MAPPING_SOURCES), value: z.string().max(1024), fallback: z.string().max(1024) })).max(100),
  brief: z.string().max(CAMPAIGN_BRIEF_MAX, `Brief Kampanye paling panjang ${CAMPAIGN_BRIEF_MAX} karakter.`),
  filter: audienceFilterSchema,
});
export type CampaignDraftInput = z.input<typeof draftSchema>;

export type SaveResult = { ok: true; id: string; savedAt: string } | { ok: false; message: string };

/** Simpan draft. Draft boleh belum lengkap; yang wajib hanya nama. */
export async function saveCampaignDraft(input: CampaignDraftInput): Promise<SaveResult> {
  const denied = await adminOnly();
  if (denied) return { ok: false, message: denied };
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Isian Kampanye tidak valid." };
  const d = parsed.data;
  if (d.name === "") return { ok: false, message: "Isi nama Kampanye dulu, lalu simpan." };

  const supabase = await createClient();
  let variableCount = 0;
  if (d.templateId) {
    const { data: t } = await supabase.schema("pesan").from("templates").select("id, variable_count").eq("id", d.templateId).maybeSingle();
    if (!t) return { ok: false, message: "Template tidak ditemukan. Sinkronkan Template lalu pilih lagi." };
    variableCount = t.variable_count;
  }
  const fields = {
    name: d.name,
    kind: d.kind,
    template_id: d.templateId,
    variable_mapping: d.mapping.slice(0, variableCount),
    ai_brief: d.brief.trim(),
    audience_filter: parseAudienceFilter(d.filter),
  };

  const user = await getCurrentUser();
  const query = d.id
    ? supabase.schema("kampanye").from("campaigns").update(fields).eq("id", d.id).eq("status", "draft").select("id, updated_at").maybeSingle()
    : supabase.schema("kampanye").from("campaigns").insert({ ...fields, created_by: user.id }).select("id, updated_at").single();
  const { data, error } = await query;
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : "Draft gagal disimpan. Coba lagi." };
  if (!data) return { ok: false, message: "Kampanye ini sudah tidak berstatus draft, jadi tidak bisa diubah lagi." };
  revalidatePath("/campaigns");
  return { ok: true, id: data.id, savedAt: data.updated_at };
}

export type PreviewResult = { ok: true; summary: AudienceSummary } | { ok: false; message: string };

/** Hitung penerima untuk Filter Audiens & jenis Kampanye saat ini (dipanggil setiap filter berubah). */
export async function previewAudience(kind: string, filter: unknown): Promise<PreviewResult> {
  const denied = await adminOnly();
  if (denied) return { ok: false, message: denied };
  const k = z.enum(CAMPAIGN_KINDS).safeParse(kind);
  if (!k.success) return { ok: false, message: "Jenis Kampanye tidak valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kampanye").rpc("campaign_audience_preview", { p_kind: k.data, p_filter: parseAudienceFilter(filter), p_sample_limit: 5 });
  if (error || !data) return { ok: false, message: "Jumlah penerima gagal dihitung. Coba lagi." };
  return { ok: true, summary: data as AudienceSummary };
}

export type ContactOption = { id: string; name: string; phone: string };

/** Pencarian Kontak untuk pilihan manual di Filter Audiens. */
export async function findContacts(query: string): Promise<ContactOption[]> {
  if (await adminOnly()) return [];
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.schema("kontak").rpc("search_contacts", { p_query: q, p_limit: 8, p_offset: 0 });
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, phone: formatPhone(c.phone_e164) }));
}

export async function deleteCampaignDraft(id: string): Promise<{ ok: boolean; message?: string }> {
  const denied = await adminOnly();
  if (denied) return { ok: false, message: denied };
  if (!isUuid(id)) return { ok: false, message: "Kampanye tidak ditemukan." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kampanye").from("campaigns").delete().eq("id", id).eq("status", "draft").select("id");
  if (error || !data?.length) return { ok: false, message: "Hanya Kampanye berstatus draft yang bisa dihapus." };
  revalidatePath("/campaigns");
  return { ok: true };
}

export type TestSendResult =
  | { ok: true; results: { phone: string; ok: boolean; message: string }[] }
  | { ok: false; message: string };

/**
 * Kirim Uji: Template Kampanye (draft tersimpan) ke 1–5 nomor internal. Tidak mengubah status Kampanye
 * dan tidak tercatat sebagai pengiriman Kampanye. Isian variabel memakai Kontak contoh yang dipilih,
 * atau teks pengganti bila tidak ada Kontak contoh.
 */
export async function sendCampaignTest(id: string, numbersText: string, sampleContactId: string | null): Promise<TestSendResult> {
  const denied = await adminOnly();
  if (denied) return { ok: false, message: denied };
  if (!isUuid(id)) return { ok: false, message: "Kampanye tidak ditemukan." };
  const numbers = parseTestNumbers(numbersText);
  if (!numbers.ok) return { ok: false, message: numbers.error };

  const supabase = await createClient();
  const { data: c } = await supabase
    .schema("kampanye").from("campaigns")
    .select("id, template_id, variable_mapping")
    .eq("id", id)
    .maybeSingle();
  if (!c) return { ok: false, message: "Kampanye tidak ditemukan." };
  // Template ada di schema `pesan`.
  const { data: t } = c.template_id
    ? await supabase
        .schema("pesan")
        .from("templates")
        .select("name, language, variable_count, available, whatsapp_accounts(phone_number_id)")
        .eq("id", c.template_id)
        .maybeSingle()
    : { data: null };
  if (!t) return { ok: false, message: "Pilih Template dan simpan draft dulu sebelum Kirim Uji." };
  if (!t.available) return { ok: false, message: "Template ini tidak lagi disetujui atau sudah dihapus di Kirimdev. Pilih Template lain." };
  const mapping = parseVariableMapping(c.variable_mapping, t.variable_count);
  if (mappingErrors(mapping, t.variable_count).some((e) => e !== null)) return { ok: false, message: "Lengkapi isian variabel Template dan simpan draft dulu." };

  let sample = { name: "", studyProgram: null as string | null, cohortYear: null as number | null };
  if (sampleContactId && isUuid(sampleContactId)) {
    const { data: s } = await supabase.schema("kontak").from("contacts").select("name, cohort_year, study_programs(name, level)").eq("id", sampleContactId).maybeSingle();
    if (s) {
      const sp = s.study_programs as { name: string; level: string } | null;
      sample = { name: s.name, studyProgram: sp ? `${sp.level} ${sp.name}` : null, cohortYear: s.cohort_year };
    }
  }
  const params = resolveParams(mapping, sample);

  await supabase.schema("kampanye").from("campaigns").update({ test_numbers: numbers.numbers }).eq("id", id);

  const kirimdev = kirimdevFromEnv();
  const results: { phone: string; ok: boolean; message: string }[] = [];
  for (const phone of numbers.numbers) {
    if (!kirimdev || !t.whatsapp_accounts) {
      results.push({ phone: formatPhone(phone), ok: false, message: sendErrorText("not_configured") });
      continue;
    }
    const r = await kirimdev.sendMessage(
      t.whatsapp_accounts.phone_number_id,
      { type: "template", to: phone, templateName: t.name, language: t.language, bodyParameters: params },
      crypto.randomUUID(),
    );
    results.push({ phone: formatPhone(phone), ok: r.ok, message: r.ok ? "Terkirim. Cek WhatsApp di nomor ini." : sendErrorText(r.code) });
  }
  revalidatePath(`/campaigns/${id}`);
  return { ok: true, results };
}
