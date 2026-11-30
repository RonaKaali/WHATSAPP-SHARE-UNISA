import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/server/auth/current-user";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Impor Kontak — UNISA WhatsApp Hub" };

export default async function ImportContactsPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader
        back={{ href: "/contacts", label: "Kontak" }}
        title="Impor Kontak"
        description="Tambahkan banyak Kontak sekaligus dari file CSV atau Excel. Data diperiksa dulu sebelum disimpan."
      />
      <ImportWizard />
    </>
  );
}
