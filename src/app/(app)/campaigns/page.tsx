import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { requireAdmin } from "@/server/auth/current-user";
import { listCampaigns } from "@/server/campaigns/queries";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { progressPercent } from "@/domain/campaign-send";
import { CAMPAIGN_KIND_LABEL, CAMPAIGN_STATUS_LABEL, type CampaignStatus } from "@/domain/campaigns";
import { getFormat, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Kampanye")} — UNISA WhatsApp Hub` };
}


const STATUS_STYLE: Record<CampaignStatus, string> = {
  draft: "bg-unisa-canvas text-unisa-muted",
  scheduled: "bg-unisa-gold-soft text-unisa-gold-text",
  running: "bg-unisa-mint text-unisa-accent",
  paused: "bg-unisa-gold-soft text-unisa-gold-text",
  completed: "unisa-pill-dark",
  cancelled: "bg-unisa-danger-soft text-unisa-danger",
};

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  const t = await getT();
  const fmt = await getFormat();
  await requireAdmin();
  const { dihapus } = await searchParams;
  const campaigns = await listCampaigns();

  return (
    <>
      <PageHeader
        title={t("Kampanye")}
        description={t("Kirim satu Template ke sekelompok Kontak: promosi untuk Calon Mahasiswa, informasi untuk Mahasiswa Baru.")}
        actions={
          <Link href="/campaigns/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden="true" /> {t("Buat Kampanye")}</Link>
        }
      />
      {dihapus ? <Notice tone="success">{t("Draft Kampanye sudah dihapus.")}</Notice> : null}

      {campaigns.length === 0 ? (
        <section className="grid justify-items-center gap-3 unisa-card px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-accent">
            <Megaphone className="size-5" aria-hidden="true" />
          </span>
          <p className="font-semibold">{t("Belum ada Kampanye")}</p>
          <p className="max-w-[46ch] text-[13px] text-unisa-muted">{t("Susun Kampanye pertama: pilih Template, tentukan siapa penerimanya, lalu cek pratinjau dan Kirim Uji ke nomor tim.")}</p>
          <Link href="/campaigns/new" className={buttonVariants()}>
            <Plus aria-hidden="true" /> {t("Buat Kampanye")}</Link>
        </section>
      ) : (
        <div className="overflow-hidden unisa-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Kampanye")}</TableHead>
                <TableHead>{t("Jenis")}</TableHead>
                <TableHead>{t("Template|satu")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead>{t("Kemajuan")}</TableHead>
                <TableHead className="text-right">{t("Diubah")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/campaigns/${c.id}`} className="font-semibold hover:text-unisa-accent hover:underline">
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell>{t(CAMPAIGN_KIND_LABEL[c.kind])}</TableCell>
                  <TableCell className="text-unisa-muted">{c.templateName ?? t("Belum dipilih")}</TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_STYLE[c.status]}`}>{t(CAMPAIGN_STATUS_LABEL[c.status])}</span>
                  </TableCell>
                  <TableCell className="min-w-[150px]">
                    {c.stats ? (
                      <div className="grid gap-1">
                        <div className="h-1.5 overflow-hidden rounded-full bg-unisa-canvas" aria-hidden="true">
                          <div className="h-full rounded-full bg-unisa-green" style={{ width: `${progressPercent(c.stats)}%` }} />
                        </div>
                        <span className="text-[12.5px] text-unisa-muted tabular-nums">
                          {t("{sent} / {total} terkirim", { sent: fmt.number(c.stats.sent), total: fmt.number(c.stats.total) })}
                          {c.stats.failed > 0 ? ` · ${t("{n} gagal", { n: fmt.number(c.stats.failed) })}` : ""}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[12.5px] text-unisa-muted">–</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-[13px] text-unisa-muted tabular-nums">{fmt.date(c.updatedAt, "mediumTime")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
