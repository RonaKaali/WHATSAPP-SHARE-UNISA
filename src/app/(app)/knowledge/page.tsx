import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { StudyProgramDialog } from "./study-program-dialog";
import { StudyProgramsTable, type StudyProgramRow } from "./study-programs-table";

export const metadata: Metadata = { title: "Program Studi — UNISA WhatsApp Hub" };

export default async function StudyProgramsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("study_programs")
    .select("id, name, level, faculty, is_active, contacts(count)")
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
  }));

  return (
    <>
      <PageHeader
        title="Program Studi"
        description="Program Studi UNISA Bandung untuk mengelompokkan Kontak dan menargetkan Kampanye. Program Studi yang dinonaktifkan tidak bisa dipilih untuk Kontak baru, tetapi tetap tampil di Kontak lama."
        actions={<StudyProgramDialog />}
      />
      {error ? <Notice tone="error">Daftar Program Studi gagal dimuat. Muat ulang halaman.</Notice> : <StudyProgramsTable rows={rows} />}
    </>
  );
}
