import "server-only";
import { createClient } from "@/lib/supabase/server";
import { CONTACTS_PAGE_SIZE, type ContactFilters } from "@/domain/contact-filters";
import { asConsentStatus, asContactType, type ConsentStatus, type ContactType } from "@/domain/contacts";

/** Semua kueri di sini memakai klien pengguna yang login, jadi RLS menentukan apa yang terbaca. */

export type StudyProgramOption = { id: string; name: string; level: string; faculty: string; isActive: boolean };
export type LabelOption = { id: string; name: string };

export function studyProgramLabel(p: { name: string; level: string }): string {
  return `${p.level} ${p.name}`;
}

export async function listStudyPrograms(): Promise<StudyProgramOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("study_programs")
    .select("id, name, level, faculty, is_active")
    .order("name")
    .order("level");
  if (error) throw new Error("Daftar Program Studi gagal dimuat.");
  return data.map((p) => ({ id: p.id, name: p.name, level: p.level, faculty: p.faculty, isActive: p.is_active }));
}

export async function listLabels(): Promise<LabelOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kontak").from("labels").select("id, name").order("name");
  if (error) throw new Error("Daftar label gagal dimuat.");
  return data;
}

export type ContactListRow = {
  id: string;
  name: string;
  phoneE164: string;
  contactType: ContactType;
  studyProgram: string | null;
  cohortYear: number | null;
  consentStatus: ConsentStatus;
  labelIds: string[];
};

export async function searchContacts(filters: ContactFilters): Promise<{ rows: ContactListRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kontak").rpc("search_contacts", {
    p_query: filters.q,
    p_contact_type: filters.contactType ?? undefined,
    p_study_program_id: filters.studyProgramId ?? undefined,
    p_cohort_year: filters.cohortYear ?? undefined,
    p_label_id: filters.labelId ?? undefined,
    p_consent_status: filters.consentStatus ?? undefined,
    p_limit: CONTACTS_PAGE_SIZE,
    p_offset: (filters.page - 1) * CONTACTS_PAGE_SIZE,
  });
  if (error) throw new Error("Daftar Kontak gagal dimuat.");
  // Kolom hasil fungsi bisa null walau tipe hasil generate tidak menandainya.
  const rows = data.map((r) => ({
    id: r.id,
    name: r.name,
    phoneE164: r.phone_e164,
    contactType: asContactType(r.contact_type),
    studyProgram: r.study_program_name ? studyProgramLabel({ name: r.study_program_name, level: r.study_program_level ?? "" }) : null,
    cohortYear: r.cohort_year ?? null,
    consentStatus: asConsentStatus(r.consent_status),
    labelIds: r.label_ids ?? [],
  }));
  return { rows, total: Number(data[0]?.total_count ?? 0) };
}

export type ContactDetail = {
  id: string;
  name: string;
  phoneE164: string;
  contactType: ContactType;
  studyProgramId: string | null;
  cohortYear: number | null;
  source: string;
  consentStatus: ConsentStatus;
  consentAt: string | null;
  consentSource: string | null;
  lastInboundAt: string | null;
  createdAt: string;
  updatedAt: string;
  labelIds: string[];
};

export async function getContact(id: string): Promise<ContactDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("contacts")
    .select("id, name, phone_e164, contact_type, study_program_id, cohort_year, source, consent_status, consent_at, consent_source, last_inbound_at, created_at, updated_at, contact_labels(label_id)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Kontak gagal dimuat.");
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    phoneE164: data.phone_e164,
    contactType: asContactType(data.contact_type),
    studyProgramId: data.study_program_id,
    cohortYear: data.cohort_year,
    source: data.source,
    consentStatus: asConsentStatus(data.consent_status),
    consentAt: data.consent_at,
    consentSource: data.consent_source,
    lastInboundAt: data.last_inbound_at,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    labelIds: data.contact_labels.map((l) => l.label_id),
  };
}

export type ConsentEventRow = {
  id: number;
  status: ConsentStatus;
  previousStatus: ConsentStatus | null;
  consentAt: string | null;
  source: string | null;
  recordedByName: string;
  createdAt: string;
};

export async function getConsentHistory(contactId: string): Promise<ConsentEventRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("consent_events")
    .select("id, status, previous_status, consent_at, source, recorded_by_name, created_at")
    .eq("contact_id", contactId)
    .order("id", { ascending: false });
  if (error) throw new Error("Riwayat Persetujuan gagal dimuat.");
  return data.map((e) => ({
    id: e.id,
    status: asConsentStatus(e.status),
    previousStatus: e.previous_status ? asConsentStatus(e.previous_status) : null,
    consentAt: e.consent_at,
    source: e.source,
    recordedByName: e.recorded_by_name,
    createdAt: e.created_at,
  }));
}
