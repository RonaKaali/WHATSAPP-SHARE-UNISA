import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/current-user";
import { getCampaign, getEditorOptions } from "@/server/campaigns/queries";
import { isUuid } from "@/domain/contacts";
import { CAMPAIGN_KIND_LABEL, CAMPAIGN_STATUS_LABEL } from "@/domain/campaigns";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { CampaignEditor } from "../campaign-editor";

export const metadata: Metadata = { title: "Kampanye — UNISA WhatsApp Hub" };

export default async function CampaignPage({ params }: PageProps<"/campaigns/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const draft = await getCampaign(id);
  if (!draft) notFound();

  const meta = (
    <span className="rounded-full bg-unisa-canvas px-2.5 py-1 text-[12px] font-semibold text-unisa-muted">
      {CAMPAIGN_KIND_LABEL[draft.kind]} · {CAMPAIGN_STATUS_LABEL[draft.status]}
    </span>
  );

  if (draft.status !== "draft") {
    return (
      <>
        <PageHeader title={draft.name} back={{ href: "/campaigns", label: "Kampanye" }} meta={meta} />
        <Notice tone="info">Kampanye ini sudah tidak berstatus draft, jadi Template, isian, dan Filter Audiens-nya tidak bisa diubah.</Notice>
      </>
    );
  }

  const options = await getEditorOptions(draft);
  return (
    <>
      <PageHeader title={draft.name} back={{ href: "/campaigns", label: "Kampanye" }} meta={meta} />
      <CampaignEditor draft={draft} options={options} />
    </>
  );
}
