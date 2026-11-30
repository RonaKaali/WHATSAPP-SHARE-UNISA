import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { StudyProgramDialog } from "./study-program-dialog";
import { StudyProgramsTable, type StudyProgramRow } from "./study-programs-table";

export const metadata: Metadata = { title: "Program Studi — UNISA WhatsApp Hub" };

export default async function StudyProgramsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("study_programs")
    .select("id, name, level, faculty, is_active, contacts(count)")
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
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">Program Studi</h1>
          <p className="max-w-prose text-unisa-muted">
            Daftar Program Studi UNISA untuk mengelompokkan Kontak. Program Studi yang dinonaktifkan tidak bisa dipilih untuk Kontak baru, tetapi tetap tampil di Kontak lama.
          </p>
        </div>
        <StudyProgramDialog />
      </div>
      {error ? <Notice tone="error">Daftar Program Studi gagal dimuat. Muat ulang halaman.</Notice> : <StudyProgramsTable rows={rows} />}
    </>
  );
}
