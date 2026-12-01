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

export const metadata: Metadata = { title: "Kampanye — UNISA WhatsApp Hub" };

const number = new Intl.NumberFormat("id-ID");
const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

const STATUS_STYLE: Record<CampaignStatus, string> = {
  draft: "bg-unisa-canvas text-unisa-muted",
  scheduled: "bg-unisa-gold-soft text-[#8a6d14]",
  running: "bg-unisa-mint text-unisa-green-dark",
  paused: "bg-unisa-gold-soft text-[#8a6d14]",
  completed: "bg-unisa-green-deep text-unisa-lime",
  cancelled: "bg-unisa-danger-soft text-unisa-danger",
};

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  await requireAdmin();
  const { dihapus } = await searchParams;
  const campaigns = await listCampaigns();

  return (
    <>
      <PageHeader
        title="Kampanye"
        description="Kirim satu Template ke sekelompok Kontak: promosi untuk Calon Mahasiswa, informasi untuk Mahasiswa Baru."
        actions={
          <Link href="/campaigns/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden="true" /> Buat Kampanye
          </Link>
        }
      />
      {dihapus ? <Notice tone="success">Draft Kampanye sudah dihapus.</Notice> : null}

      {campaigns.length === 0 ? (
        <section className="grid justify-items-center gap-3 rounded-2xl border border-unisa-border bg-white px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-green-dark">
            <Megaphone className="size-5" aria-hidden="true" />
          </span>
          <p className="font-semibold">Belum ada Kampanye</p>
          <p className="max-w-[46ch] text-[13px] text-unisa-muted">Susun Kampanye pertama: pilih Template, tentukan siapa penerimanya, lalu cek pratinjau dan Kirim Uji ke nomor tim.</p>
          <Link href="/campaigns/new" className={buttonVariants()}>
            <Plus aria-hidden="true" /> Buat Kampanye
          </Link>
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-unisa-border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kampanye</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Kemajuan</TableHead>
                <TableHead className="text-right">Diubah</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/campaigns/${c.id}`} className="font-semibold hover:text-unisa-green-dark hover:underline">
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell>{CAMPAIGN_KIND_LABEL[c.kind]}</TableCell>
                  <TableCell className="text-unisa-muted">{c.templateName ?? "Belum dipilih"}</TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_STYLE[c.status]}`}>{CAMPAIGN_STATUS_LABEL[c.status]}</span>
                  </TableCell>
                  <TableCell className="min-w-[150px]">
                    {c.stats ? (
                      <div className="grid gap-1">
                        <div className="h-1.5 overflow-hidden rounded-full bg-unisa-canvas" aria-hidden="true">
                          <div className="h-full rounded-full bg-unisa-green" style={{ width: `${progressPercent(c.stats)}%` }} />
                        </div>
                        <span className="text-[12.5px] text-unisa-muted tabular-nums">
                          {number.format(c.stats.sent)} / {number.format(c.stats.total)} terkirim
                          {c.stats.failed > 0 ? ` · ${number.format(c.stats.failed)} gagal` : ""}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[12.5px] text-unisa-muted">–</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-[13px] text-unisa-muted tabular-nums">{dateTime.format(new Date(c.updatedAt))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
