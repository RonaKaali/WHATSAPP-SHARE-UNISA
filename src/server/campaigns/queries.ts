import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parseCampaignStats, type CampaignStats } from "@/domain/campaign-send";
import { asCampaignKind, asCampaignStatus, parseAudienceFilter, type AudienceFilter, type CampaignKind, type CampaignStatus } from "@/domain/campaigns";

export type CampaignListItem = {
  id: string;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  templateName: string | null;
  updatedAt: string;
  /** Hitungan penerima untuk Kampanye yang sudah mulai; null untuk draft/terjadwal. */
  stats: CampaignStats | null;
};

export async function listCampaigns(): Promise<CampaignListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kampanye").from("campaigns")
    .select("id, name, kind, status, updated_at, template_id, stats")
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
  // Kampanye yang selesai/dibatalkan memakai statistik tersimpan; yang berjalan/dijeda dihitung langsung.
  const live = new Map<string, CampaignStats>();
  await Promise.all(
    (data ?? [])
      .filter((c) => c.status === "running" || c.status === "paused")
      .map(async (c) => {
        const { data: p } = await supabase.schema("kampanye").rpc("campaign_progress", { p_campaign_id: c.id });
        live.set(c.id, parseCampaignStats(p));
      }),
  );
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    kind: asCampaignKind(c.kind),
    status: asCampaignStatus(c.status),
    templateName: c.template_id ? (names.get(c.template_id) ?? null) : null,
    updatedAt: c.updated_at,
    stats: live.get(c.id) ?? (c.status === "completed" || c.status === "cancelled" ? parseCampaignStats(c.stats) : null),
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

export type CampaignMonitor = {
  id: string;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  templateName: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  pausedReason: string | null;
  stats: CampaignStats;
};

/** Kampanye yang sudah tidak draft, dengan hitungan penerima terbaru. */
export async function getCampaignMonitor(id: string): Promise<CampaignMonitor | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kampanye").from("campaigns")
    .select("id, name, kind, status, template_id, scheduled_at, started_at, completed_at, paused_reason")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Kampanye gagal dimuat.");
  if (!data) return null;
  const [template, progress] = await Promise.all([
    data.template_id ? supabase.schema("pesan").from("templates").select("name").eq("id", data.template_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.schema("kampanye").rpc("campaign_progress", { p_campaign_id: id }),
  ]);
  return {
    id: data.id,
    name: data.name,
    kind: asCampaignKind(data.kind),
    status: asCampaignStatus(data.status),
    templateName: template.data?.name ?? null,
    scheduledAt: data.scheduled_at,
    startedAt: data.started_at,
    completedAt: data.completed_at,
    pausedReason: data.paused_reason,
    stats: parseCampaignStats(progress.data),
  };
}

export type FailedRecipient = {
  contactId: string;
  name: string;
  phoneE164: string;
  errorCode: string | null;
  errorMessage: string | null;
  retryable: boolean;
  failedAt: string | null;
};

/** Penerima yang gagal (terbaru dulu). `code`: hanya alasan tertentu. */
export async function listFailedRecipients(id: string, opts: { code?: string | null; limit?: number } = {}): Promise<FailedRecipient[]> {
  const supabase = await createClient();
  let query = supabase
    .schema("kampanye").from("campaign_recipients")
    .select("contact_id, error_code, error_message, retryable, failed_at")
    .eq("campaign_id", id)
    .eq("status", "failed")
    .order("failed_at", { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.code) query = query.eq("error_code", opts.code);
  const { data, error } = await query;
  if (error) throw new Error("Daftar gagal kirim gagal dimuat.");
  const ids = (data ?? []).map((r) => r.contact_id);
  const contacts = new Map<string, { name: string; phone_e164: string }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: rows } = await supabase.schema("kontak").from("contacts").select("id, name, phone_e164").in("id", ids.slice(i, i + 200));
    for (const c of rows ?? []) contacts.set(c.id, c);
  }
  return (data ?? []).map((r) => ({
    contactId: r.contact_id,
    name: contacts.get(r.contact_id)?.name ?? "(Kontak dihapus)",
    phoneE164: contacts.get(r.contact_id)?.phone_e164 ?? "",
    errorCode: r.error_code,
    errorMessage: r.error_message,
    retryable: r.retryable,
    failedAt: r.failed_at,
  }));
}

/** Jumlah gagal per alasan, untuk filter. */
export async function failureReasons(id: string): Promise<{ code: string; count: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase.schema("kampanye").from("campaign_recipients").select("error_code").eq("campaign_id", id).eq("status", "failed").limit(10000);
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.error_code ?? "", (counts.get(r.error_code ?? "") ?? 0) + 1);
  return [...counts].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count);
}

export type ContactCampaign = { name: string; kind: CampaignKind; status: string; sentAt: string | null; repliedAt: string | null };

/** Kampanye yang pernah dikirim ke Kontak (terbaru dulu), untuk profil di Inbox. Semua pengguna aktif. */
export async function contactCampaigns(contactId: string): Promise<ContactCampaign[]> {
  const supabase = await createClient();
  const { data } = await supabase.schema("kampanye").rpc("contact_campaigns", { p_contact_id: contactId });
  return (data ?? []).map((c) => ({ name: c.name, kind: asCampaignKind(c.kind), status: c.status, sentAt: c.sent_at, repliedAt: c.replied_at }));
}
