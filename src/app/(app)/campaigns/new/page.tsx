import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/current-user";
import { getEditorOptions } from "@/server/campaigns/queries";
import { PageHeader } from "@/components/page-header";
import { CampaignEditor } from "../campaign-editor";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Buat Kampanye")} — UNISA WhatsApp Hub` };
}

export default async function NewCampaignPage() {
  const t = await getT();
  await requireAdmin();
  const options = await getEditorOptions(null);
  return (
    <>
      <PageHeader title={t("Buat Kampanye")} back={{ href: "/campaigns", label: t("Kampanye") }} />
      <CampaignEditor draft={null} options={options} />
    </>
  );
}
