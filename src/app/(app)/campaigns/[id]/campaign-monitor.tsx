import Link from "next/link";
import { Download } from "lucide-react";
import { Notice } from "@/components/notice";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPhone } from "@/domain/contacts";
import { percentOf, progressPercent, recipientErrorLabel } from "@/domain/campaign-send";
import { failureReasons, listFailedRecipients, type CampaignMonitor as Monitor } from "@/server/campaigns/queries";
import { CampaignControls } from "./campaign-controls";

const number = new Intl.NumberFormat("id-ID");
const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
const wib = (iso: string) => `${dateTime.format(new Date(iso))} WIB`;

/** Pantau Kampanye yang sudah tidak draft: hitungan penerima, kontrol, dan daftar yang gagal. */
export async function CampaignMonitor({ campaign, reason }: { campaign: Monitor; reason: string | null }) {
  const s = campaign.stats;
  const [reasons, failed] = await Promise.all([failureReasons(campaign.id), listFailedRecipients(campaign.id, { code: reason, limit: 200 })]);
  const percent = progressPercent(s);
  const live = campaign.status === "running" || campaign.status === "paused";

  const counters: { label: string; value: number; note?: string }[] = [
    { label: "Terkirim", value: s.sent, note: percentOf(s.sent, s.total) },
    { label: "Diterima", value: s.delivered, note: percentOf(s.delivered, s.sent) + " dari terkirim" },
    { label: "Dibaca", value: s.read, note: percentOf(s.read, s.sent) + " dari terkirim" },
    { label: "Dibalas", value: s.replied, note: percentOf(s.replied, s.sent) + " dari terkirim" },
    { label: "Gagal", value: s.failed, note: s.failedRetryable > 0 ? `${number.format(s.failedRetryable)} bisa dikirim ulang` : undefined },
    { label: "Dilewati", value: s.skipped, note: s.skipped > 0 ? "Berhenti Berlangganan sebelum terkirim" : undefined },
  ];

  return (
    <div className="grid gap-5">
      <RealtimeRefresh schema="kampanye" table="campaigns" filter={`id=eq.${campaign.id}`} />
      {live ? <RealtimeRefresh schema="kampanye" table="campaign_recipients" filter={`campaign_id=eq.${campaign.id}`} delayMs={1500} /> : null}

      {campaign.status === "paused" ? (
        <Notice tone="warning">
          <strong>Pengiriman dijeda.</strong> {campaign.pausedReason ?? "Dijeda oleh Admin."}
        </Notice>
      ) : null}
      {campaign.status === "scheduled" && campaign.scheduledAt ? (
        <Notice tone="info">Dijadwalkan {wib(campaign.scheduledAt)}. Penerima ditentukan saat jadwal tiba.</Notice>
      ) : null}
      {campaign.status === "cancelled" ? <Notice tone="info">Kampanye dibatalkan. Penerima yang belum dikirimi tidak dikirimi.</Notice> : null}

      <section className="grid gap-4 rounded-2xl bg-unisa-green-deep p-5 text-white" aria-label="Kemajuan pengiriman">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-white/75">Diproses</p>
            <p className="text-[40px] leading-none font-bold tabular-nums text-unisa-lime">
              {number.format(s.sent + s.failed + s.skipped)}
              <span className="text-[18px] font-semibold text-white/70"> / {number.format(s.total)} penerima</span>
            </p>
          </div>
          <p className="text-[13px] text-white/75">
            {campaign.startedAt ? `Mulai ${wib(campaign.startedAt)}` : null}
            {campaign.completedAt ? ` · Selesai ${wib(campaign.completedAt)}` : null}
          </p>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Penerima yang sudah diproses">
          <div className="h-full rounded-full bg-unisa-lime transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        {live && s.pending + s.queued > 0 ? <p className="text-[13px] text-white/75">{number.format(s.pending + s.queued)} penerima masih menunggu giliran.</p> : null}
      </section>

      <dl className="grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
        {counters.map((c) => (
          <div key={c.label} className="grid gap-1 rounded-2xl border border-unisa-border bg-white p-4">
            <dt className="text-[13px] text-unisa-muted">{c.label}</dt>
            <dd className="text-[26px] leading-none font-bold tabular-nums">{number.format(c.value)}</dd>
            {c.note ? <dd className="text-xs text-unisa-muted">{c.note}</dd> : null}
          </div>
        ))}
      </dl>

      <CampaignControls id={campaign.id} status={campaign.status} failedRetryable={s.failedRetryable} />

      {s.failed > 0 ? (
        <section className="grid gap-3 rounded-2xl border border-unisa-border bg-white p-5" aria-labelledby="failed-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="failed-title" className="text-[14px] font-bold">
              Gagal dikirim
            </h2>
            <a href={`/campaigns/${campaign.id}/gagal${reason ? `?alasan=${encodeURIComponent(reason)}` : ""}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Download aria-hidden="true" /> Unduh CSV
            </a>
          </div>
          <nav aria-label="Saring alasan" className="flex flex-wrap gap-1.5">
            <Link
              href={`/campaigns/${campaign.id}`}
              aria-current={reason ? undefined : "page"}
              className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${reason ? "bg-unisa-canvas text-unisa-muted hover:text-foreground" : "bg-unisa-green-deep text-white"}`}
            >
              Semua ({number.format(s.failed)})
            </Link>
            {reasons.map((r) => (
              <Link
                key={r.code}
                href={`/campaigns/${campaign.id}?alasan=${encodeURIComponent(r.code)}`}
                aria-current={reason === r.code ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${reason === r.code ? "bg-unisa-green-deep text-white" : "bg-unisa-canvas text-unisa-muted hover:text-foreground"}`}
              >
                {recipientErrorLabel(r.code || null)} ({number.format(r.count)})
              </Link>
            ))}
          </nav>
          <div className="overflow-hidden rounded-xl border border-unisa-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Alasan</TableHead>
                  <TableHead className="text-right max-[560px]:hidden">Waktu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {failed.map((f) => (
                  <TableRow key={f.contactId}>
                    <TableCell>
                      <Link href={`/contacts/${f.contactId}`} className="font-semibold hover:underline">
                        {f.name || "Tanpa nama"}
                      </Link>
                      <span className="block text-xs text-unisa-muted tabular-nums">{f.phoneE164 ? formatPhone(f.phoneE164) : ""}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {recipientErrorLabel(f.errorCode)}
                      {f.retryable ? <span className="block text-xs text-unisa-muted">Bisa dikirim ulang</span> : null}
                    </TableCell>
                    <TableCell className="text-right text-[13px] text-unisa-muted tabular-nums max-[560px]:hidden">{f.failedAt ? dateTime.format(new Date(f.failedAt)) : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {failed.length >= 200 ? <p className="text-xs text-unisa-muted">Menampilkan 200 terbaru. Unduh CSV untuk daftar lengkap.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
