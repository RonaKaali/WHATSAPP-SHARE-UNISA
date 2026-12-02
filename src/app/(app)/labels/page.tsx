import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { AddLabelForm, LabelsTable, type LabelRow } from "./labels-ui";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Label")} — UNISA WhatsApp Hub` };
}

export default async function LabelsPage() {
  const t = await getT();
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kontak").from("labels").select("id, name, contact_labels(count)").order("name");

  const rows: LabelRow[] = (data ?? []).map((l) => ({ id: l.id, name: l.name, contactCount: l.contact_labels[0]?.count ?? 0 }));

  return (
    <>
      <PageHeader
        title={t("Label")}
        description={t("Label menandai Kontak di luar jenis, Program Studi, dan Angkatan, misalnya asal acara atau sekolah. Staf CS bisa menempelkan label ke Kontak; hanya Admin yang bisa membuat dan menghapusnya.")}
      />
      <AddLabelForm />
      {error ? <Notice tone="error">{t("Daftar label gagal dimuat. Muat ulang halaman.")}</Notice> : <LabelsTable rows={rows} />}
    </>
  );
}
