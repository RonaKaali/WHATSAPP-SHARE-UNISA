import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { AddLabelForm, LabelsTable, type LabelRow } from "./labels-ui";

export const metadata: Metadata = { title: "Label — UNISA WhatsApp Hub" };

export default async function LabelsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("labels").select("id, name, contact_labels(count)").order("name");

  const rows: LabelRow[] = (data ?? []).map((l) => ({ id: l.id, name: l.name, contactCount: l.contact_labels[0]?.count ?? 0 }));

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Label</h1>
        <p className="max-w-prose text-unisa-muted">
          Label menandai Kontak di luar jenis, Program Studi, dan Angkatan, misalnya asal acara atau sekolah. Staf CS bisa menempelkan label ke Kontak; hanya Admin yang bisa membuat dan menghapusnya.
        </p>
      </div>
      <AddLabelForm />
      {error ? <Notice tone="error">Daftar label gagal dimuat. Muat ulang halaman.</Notice> : <LabelsTable rows={rows} />}
    </>
  );
}
