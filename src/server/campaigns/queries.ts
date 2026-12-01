import "server-only";
import { createClient } from "@/lib/supabase/server";
import { asCampaignKind, asCampaignStatus, parseAudienceFilter, type AudienceFilter, type CampaignKind, type CampaignStatus } from "@/domain/campaigns";

export type CampaignListItem = {
  id: string;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  templateName: string | null;
  updatedAt: string;
};

export async function listCampaigns(): Promise<CampaignListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kampanye").from("campaigns")
    .select("id, name, kind, status, updated_at, template_id")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Daftar Kampanye gagal dimuat.");
  // Template ada di schema `pesan`.
  const templateIds = [...new Set((data ?? []).map((c) => c.template_id).filter((v): v is string => Boolean(v)))];
  const names = new Map<string, string>();
  if (templateIds.length > 0) {
    const { data: templates } = await supabase.schema("pesan").from("templates").select("id, name").in("id", templateIds);
    for (const t of templates ?? []) names.set(t.id, t.name);
  }
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: asCampaignKind(c.kind),
    status: asCampaignStatus(c.status),
    templateName: c.template_id ? (names.get(c.template_id) ?? null) : null,
    updatedAt: c.updated_at,
  }));
}

export type EditorTemplate = {
  id: string;
  name: string;
  language: string;
  category: string | null;
  bodyText: string | null;
  variableCount: number;
  available: boolean;
};

export type CampaignDraft = {
  id: string;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  templateId: string | null;
  variableMapping: unknown;
  brief: string;
  filter: AudienceFilter;
  testNumbers: string[];
  updatedAt: string;
};

export type EditorOptions = {
  templates: EditorTemplate[];
  programs: { id: string; label: string; isActive: boolean }[];
  labels: { id: string; name: string }[];
  cohortYears: number[];
  dailyRecipientWarning: number;
  /** Kontak yang dipilih manual di draft ini, untuk ditampilkan sebagai chip. */
  pickedContacts: PickedContact[];
};

export type PickedContact = { id: string; name: string; phoneE164: string };

export async function getCampaign(id: string): Promise<CampaignDraft | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kampanye").from("campaigns")
    .select("id, name, kind, status, template_id, variable_mapping, ai_brief, audience_filter, test_numbers, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Kampanye gagal dimuat.");
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    kind: asCampaignKind(data.kind),
    status: asCampaignStatus(data.status),
    templateId: data.template_id,
    variableMapping: data.variable_mapping,
    brief: data.ai_brief,
    filter: parseAudienceFilter(data.audience_filter),
    testNumbers: data.test_numbers,
    updatedAt: data.updated_at,
  };
}

export async function getEditorOptions(draft: CampaignDraft | null): Promise<EditorOptions> {
  const supabase = await createClient();
  const [templates, programs, labels, years, settings] = await Promise.all([
    supabase.schema("pesan").from("templates").select("id, name, language, category, body_text, variable_count, available").order("name"),
    supabase.schema("kontak").from("study_programs").select("id, name, level, is_active").order("level").order("name"),
    supabase.schema("kontak").from("labels").select("id, name").order("name"),
    supabase.schema("kontak").from("contacts").select("cohort_year").not("cohort_year", "is", null).order("cohort_year", { ascending: false }).limit(5000),
    supabase.schema("sistem").from("ai_settings").select("daily_recipient_warning").maybeSingle(),
  ]);
  if (templates.error || programs.error || labels.error) throw new Error("Data penyusun Kampanye gagal dimuat.");

  const picked = draft?.filter.contact_ids ?? [];
  let pickedContacts: PickedContact[] = [];
  if (picked.length > 0) {
    const { data } = await supabase.schema("kontak").from("contacts").select("id, name, phone_e164").in("id", picked);
    pickedContacts = (data ?? []).map((c) => ({ id: c.id, name: c.name, phoneE164: c.phone_e164 }));
  }

  const yearSet = new Set((years.data ?? []).map((y) => y.cohort_year as number));
  for (const y of draft?.filter.cohort_years ?? []) yearSet.add(y);

  return {
    // Template yang sudah tidak tersedia tetap dimuat bila dipakai draft ini, agar alasannya bisa ditampilkan.
    templates: (templates.data ?? [])
      .filter((t) => t.available || t.id === draft?.templateId)
      .map((t) => ({
        id: t.id,
        name: t.name,
        language: t.language,
        category: t.category,
        bodyText: t.body_text,
        variableCount: t.variable_count,
        available: t.available,
      })),
    programs: (programs.data ?? [])
      .filter((p) => p.is_active || draft?.filter.study_program_ids.includes(p.id))
      .map((p) => ({ id: p.id, label: `${p.level} ${p.name}`, isActive: p.is_active })),
    labels: labels.data ?? [],
    cohortYears: [...yearSet].sort((a, b) => b - a),
    dailyRecipientWarning: settings.data?.daily_recipient_warning ?? 250,
    pickedContacts,
  };
}
