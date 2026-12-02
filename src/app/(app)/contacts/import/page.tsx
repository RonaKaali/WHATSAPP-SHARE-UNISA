import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/server/auth/current-user";
import { ImportWizard } from "./import-wizard";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Impor Kontak")} — UNISA WhatsApp Hub` };
}

export default async function ImportContactsPage() {
  const t = await getT();
  await requireAdmin();
  return (
    <>
      <PageHeader
        back={{ href: "/contacts", label: t("Kontak") }}
        title={t("Impor Kontak")}
        description={t("Tambahkan banyak Kontak sekaligus dari file CSV atau Excel. Data diperiksa dulu sebelum disimpan.")}
      />
      <ImportWizard />
    </>
  );
}
