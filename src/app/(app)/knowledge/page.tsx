import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { StudyProgramDialog } from "./study-program-dialog";
import { KnowledgeTabs } from "./knowledge-tabs";
import { StudyProgramsTable, type StudyProgramRow } from "./study-programs-table";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Knowledge Base")} — UNISA WhatsApp Hub` };
}

export default async function StudyProgramsPage() {
  const t = await getT();
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("study_programs")
    .select("id, name, level, faculty, ai_description, is_active, contacts(count)")
    .order("faculty")
    .order("is_active", { ascending: false })
    .order("name")
    .order("level");

  const rows: StudyProgramRow[] = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    level: p.level,
    faculty: p.faculty,
    isActive: p.is_active,
    contactCount: p.contacts[0]?.count ?? 0,
    aiDescription: p.ai_description,
  }));

  return (
    <>
      <PageHeader
        title={t("Knowledge Base")}
        description={t("Sumber jawaban AI. AI hanya menyebut fakta dari Program Studi aktif, FAQ aktif, dan Catatan aktif di sini.")}
        actions={<StudyProgramDialog />}
      />
      <KnowledgeTabs active="programs" />
      <p className="text-[13px] text-unisa-muted">
        {t("Program Studi juga dipakai untuk mengelompokkan Kontak dan menargetkan Kampanye. Yang dinonaktifkan tidak bisa dipilih untuk Kontak baru dan tidak dipakai AI, tetapi tetap tampil di Kontak lama.")}</p>
      {error ? <Notice tone="error">{t("Daftar Program Studi gagal dimuat. Muat ulang halaman.")}</Notice> : <StudyProgramsTable rows={rows} />}
    </>
  );
}
