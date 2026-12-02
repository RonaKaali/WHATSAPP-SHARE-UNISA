import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/current-user";
import { getCampaign, getCampaignMonitor, getEditorOptions } from "@/server/campaigns/queries";
import { isUuid } from "@/domain/contacts";
import { CAMPAIGN_KIND_LABEL, CAMPAIGN_STATUS_LABEL } from "@/domain/campaigns";
import { PageHeader } from "@/components/page-header";
import { CampaignEditor } from "../campaign-editor";
import { CampaignMonitor } from "./campaign-monitor";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Kampanye")} — UNISA WhatsApp Hub` };
}

export default async function CampaignPage({ params, searchParams }: PageProps<"/campaigns/[id]">) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const { alasan } = await searchParams;
  if (!isUuid(id)) notFound();
  const draft = await getCampaign(id);
  if (!draft) notFound();

  const meta = (
    <span className="rounded-full bg-unisa-canvas px-2.5 py-1 text-[12px] font-semibold text-unisa-muted">
      {t(CAMPAIGN_KIND_LABEL[draft.kind])} · {t(CAMPAIGN_STATUS_LABEL[draft.status])}
    </span>
  );

  if (draft.status !== "draft") {
    const monitor = await getCampaignMonitor(id);
    if (!monitor) notFound();
    return (
      <>
        <PageHeader
          title={draft.name}
          back={{ href: "/campaigns", label: t("Kampanye") }}
          meta={meta}
          description={monitor.templateName ? `Template ${monitor.templateName}` : undefined}
        />
        <CampaignMonitor campaign={monitor} reason={typeof alasan === "string" && alasan !== "" ? alasan.slice(0, 100) : null} />
      </>
    );
  }

  const options = await getEditorOptions(draft);
  return (
    <>
      <PageHeader title={draft.name} back={{ href: "/campaigns", label: t("Kampanye") }} meta={meta} />
      <CampaignEditor draft={draft} options={options} />
    </>
  );
}
