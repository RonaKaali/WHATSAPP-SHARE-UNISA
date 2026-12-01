import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/current-user";
import { getEditorOptions } from "@/server/campaigns/queries";
import { PageHeader } from "@/components/page-header";
import { CampaignEditor } from "../campaign-editor";

export const metadata: Metadata = { title: "Buat Kampanye — UNISA WhatsApp Hub" };

export default async function NewCampaignPage() {
  await requireAdmin();
  const options = await getEditorOptions(null);
  return (
    <>
      <PageHeader title="Buat Kampanye" back={{ href: "/campaigns", label: "Kampanye" }} />
      <CampaignEditor draft={null} options={options} />
    </>
  );
}
