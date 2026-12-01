import "server-only";
import { createClient } from "@/lib/supabase/server";
import { asConsentStatus, asContactType, type ConsentStatus, type ContactType } from "@/domain/contacts";
import { studyProgramLabel } from "@/server/contacts/queries";

export type DashboardStats = {
  total: number;
  byType: Record<ContactType, number>;
  byConsent: Record<ConsentStatus, number>;
  /** Calon Mahasiswa yang Setuju: penerima sah Kampanye Promosi. */
  promotable: number;
  programs: { id: string; label: string; count: number; isActive: boolean }[];
  withoutProgram: number;
  recent: { id: string; name: string; phoneE164: string; contactType: ContactType; consentStatus: ConsentStatus; program: string | null; createdAt: string }[];
  labelCount: number;
};

export async function getDashboardStats(): Promise<DashboardStats> {
  const supabase = await createClient();
  const count = (build: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => build(base()).then((r) => {
    if (r.error) throw new Error("Dashboard gagal dimuat.");
    return r.count ?? 0;
  });
  function base() {
    return supabase.schema("kontak").from("contacts").select("id", { count: "exact", head: true });
  }

  const [total, calon, maba, optedIn, optedOut, promotable, withoutProgram, programsResult, recentResult, labelsResult] = await Promise.all([
    count((q) => q),
    count((q) => q.eq("contact_type", "calon_mahasiswa")),
    count((q) => q.eq("contact_type", "mahasiswa_baru")),
    count((q) => q.eq("consent_status", "opted_in")),
    count((q) => q.eq("consent_status", "opted_out")),
    count((q) => q.eq("contact_type", "calon_mahasiswa").eq("consent_status", "opted_in")),
    count((q) => q.is("study_program_id", null)),
    supabase.schema("kontak").from("study_programs").select("id, name, level, is_active, contacts(count)"),
    supabase
      .schema("kontak").from("contacts")
      .select("id, name, phone_e164, contact_type, consent_status, created_at, study_programs(name, level)")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.schema("kontak").from("labels").select("id", { count: "exact", head: true }),
  ]);
  if (programsResult.error || recentResult.error || labelsResult.error) throw new Error("Dashboard gagal dimuat.");

  return {
    total,
    byType: { calon_mahasiswa: calon, mahasiswa_baru: maba, unknown: total - calon - maba },
    byConsent: { opted_in: optedIn, opted_out: optedOut, unknown: total - optedIn - optedOut },
    promotable,
    programs: programsResult.data
      .map((p) => ({ id: p.id, label: studyProgramLabel(p), count: p.contacts[0]?.count ?? 0, isActive: p.is_active }))
      .filter((p) => p.isActive || p.count > 0),
    withoutProgram,
    recent: recentResult.data.map((c) => ({
      id: c.id,
      name: c.name,
      phoneE164: c.phone_e164,
      contactType: asContactType(c.contact_type),
      consentStatus: asConsentStatus(c.consent_status),
      program: c.study_programs ? studyProgramLabel(c.study_programs) : null,
      createdAt: c.created_at,
    })),
    labelCount: labelsResult.count ?? 0,
  };
}
