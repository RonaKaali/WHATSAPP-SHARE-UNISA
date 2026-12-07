import Link from "next/link";
import { Inbox, UserRoundCheck } from "lucide-react";
import { PERIODS, PERIOD_LABEL, replyRate, type Period } from "@/domain/dashboard";
import type { AdminOverview } from "@/server/dashboard/monitoring";
import { Panel } from "@/components/page-header";
import { getFormat, getT } from "@/i18n/server";

const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  running: "Sedang dikirim",
  paused: "Dijeda",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  scheduled: "Terjadwal",
};

function Tile({ label, value, note, href }: { label: string; value: string; note: string; href?: string }) {
  const body = (
    <>
      <span className="text-xs font-semibold text-unisa-muted">{label}</span>
      <span className="font-heading text-[26px] leading-tight font-extrabold tabular-nums">{value}</span>
      <span className="text-[12.5px] text-unisa-muted">{note}</span>
    </>
  );
  return href ? (
    <Link href={href} className="unisa-card grid gap-1.5 p-4 transition-shadow duration-200 hover:shadow-card-hover">{body}</Link>
  ) : (
    <div className="unisa-card grid gap-1.5 p-4">{body}</div>
  );
}

/** Angka operasional Admin per periode (WIB). */
export async function AdminOperations({ overview: o, period }: { overview: AdminOverview; period: Period }) {
  const t = await getT();
  const fmt = await getFormat();
  const num = fmt.number;
  const usd = (v: number) => `US$${v.toFixed(v > 0 && v < 0.01 ? 4 : 2)}`;
  const active = o.activeCampaigns.running + o.activeCampaigns.paused + o.activeCampaigns.scheduled;
  const chatSent = o.chatMessages.staff.sent + o.chatMessages.ai.sent + o.chatMessages.system.sent;
  const chatFailed = o.chatMessages.staff.failed + o.chatMessages.ai.failed + o.chatMessages.system.failed;
  const rows: { label: string; sent: number; failed: number }[] = [
    { label: t("Kampanye"), ...o.campaignMessages },
    { label: t("Balasan staf"), ...o.chatMessages.staff },
    { label: t("Balasan AI"), ...o.chatMessages.ai },
    { label: t("Pesan otomatis sistem"), ...o.chatMessages.system },
  ];

  return (
    <section aria-labelledby="judul-operasional" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="judul-operasional" className="text-[19px] font-extrabold">{t("Aktivitas WhatsApp")}</h2>
          <p className="text-[13px] text-unisa-muted">{t("Periode dihitung dalam WIB. Biaya AI selalu untuk bulan berjalan.")}</p>
        </div>
        <nav aria-label={t("Periode")} className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/dashboard?periode=${p}`}
              aria-current={p === period ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${p === period ? "border-unisa-accent bg-unisa-mint text-unisa-accent" : "border-unisa-border hover:bg-unisa-canvas"}`}
            >
              {t(PERIOD_LABEL[p])}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-4 gap-4 max-[1180px]:grid-cols-2 max-[560px]:gap-3">
        <Tile
          href="/inbox"
          label={t("Menunggu staf")}
          value={num(o.waiting)}
          note={o.waiting > 0 ? t("Percakapan belum dibalas di Inbox") : t("Tidak ada yang menunggu")}
        />
        <Tile
          href="/campaigns"
          label={t("Kampanye aktif")}
          value={num(active)}
          note={t("{a} dikirim · {b} dijeda · {c} terjadwal", { a: num(o.activeCampaigns.running), b: num(o.activeCampaigns.paused), c: num(o.activeCampaigns.scheduled) })}
        />
        <Tile label={t("Minat Mendaftar")} value={num(o.registrationInterest)} note={t("Percakapan yang dikenali AI berminat mendaftar")} />
        <Tile
          href="/settings/ai"
          label={t("Biaya AI bulan ini")}
          value={usd(o.aiMonth.cost)}
          note={t("{n} panggilan AI; Uji coba {u}", { n: num(o.aiMonth.runs), u: usd(o.aiMonth.costPlayground) })}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 max-[1180px]:grid-cols-1">
        <Panel aria-labelledby="judul-terkirim" className="grid content-start gap-4">
          <div>
            <h3 id="judul-terkirim" className="text-[17px] font-extrabold">{t("Terkirim & gagal")}</h3>
            <p className="text-[13px] text-unisa-muted">
              {t("{a} terkirim, {b} gagal selama {p}.", { a: num(o.campaignMessages.sent + chatSent), b: num(o.campaignMessages.failed + chatFailed), p: t(PERIOD_LABEL[period]).toLowerCase() })}
            </p>
          </div>
          <table className="w-full text-left text-[13.5px]">
            <thead className="text-xs text-unisa-muted">
              <tr className="border-b border-unisa-border">
                <th scope="col" className="py-2 font-semibold">{t("Jenis pesan")}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t("Terkirim")}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t("Gagal")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-unisa-border/60">
                  <th scope="row" className="py-2 font-medium">{r.label}</th>
                  <td className="py-2 text-right tabular-nums">{num(r.sent)}</td>
                  <td className={`py-2 text-right tabular-nums ${r.failed > 0 ? "font-semibold text-unisa-danger" : ""}`}>{num(r.failed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-unisa-muted">{t("AI bulan ini: {a} dibalas, {b} dialihkan ke staf.", { a: num(o.aiMonth.replied), b: num(o.aiMonth.handover) })}</p>
        </Panel>

        <Panel aria-labelledby="judul-balasan" className="grid content-start gap-4">
          <div>
            <h3 id="judul-balasan" className="text-[17px] font-extrabold">{t("Tingkat balasan per Kampanye")}</h3>
            <p className="text-[13px] text-unisa-muted">{t("Penerima yang membalas dalam masa atribusi, dari yang terkirim.")}</p>
          </div>
          {o.campaigns.length === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">{t("Belum ada Kampanye yang dikirim.")}</p>
          ) : (
            <ul className="grid gap-3">
              {o.campaigns.map((c) => {
                const rate = replyRate(c.replied, c.sent);
                return (
                  <li key={c.id} className="grid gap-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                      <Link href={`/campaigns/${c.id}`} className="min-w-0 truncate font-semibold hover:underline">{c.name}</Link>
                      <span className="shrink-0 tabular-nums">
                        <span className="font-bold">{rate === null ? "—" : `${rate}%`}</span>{" "}
                        <span className="text-xs text-unisa-muted">{t("{a} dari {b}", { a: num(c.replied), b: num(c.sent) })}</span>
                      </span>
                    </div>
                    <span className="h-1.5 overflow-hidden rounded-full bg-unisa-canvas" aria-hidden="true">
                      <span className="block h-full rounded-full bg-unisa-green" style={{ width: `${rate ?? 0}%` }} />
                    </span>
                    <span className="text-xs text-unisa-muted">{t(CAMPAIGN_STATUS_LABEL[c.status] ?? c.status)}{c.startedAt ? ` · ${fmt.date(c.startedAt, "medium")}` : ""}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </section>
  );
}

/** Versi ringkas Staf CS: hanya antrian Inbox, tanpa biaya dan statistik Kampanye. */
export async function StaffQueue({ waiting, mine }: { waiting: number; mine: number }) {
  const t = await getT();
  const fmt = await getFormat();
  return (
    <section aria-label={t("Antrian Inbox")} className="grid grid-cols-2 gap-4 max-[560px]:grid-cols-1 max-[560px]:gap-3">
      <Link href="/inbox" className="unisa-card flex items-center gap-4 p-4 transition-shadow duration-200 hover:shadow-card-hover">
        <Inbox className="size-7 shrink-0 text-unisa-accent" aria-hidden="true" />
        <span className="grid">
          <span className="text-xs font-semibold text-unisa-muted">{t("Menunggu staf")}</span>
          <span className="font-heading text-[26px] leading-tight font-extrabold tabular-nums">{fmt.number(waiting)}</span>
          <span className="text-[12.5px] text-unisa-muted">{waiting > 0 ? t("Ambil dari Inbox untuk membalas") : t("Tidak ada yang menunggu")}</span>
        </span>
      </Link>
      <Link href="/inbox?tab=saya" className="unisa-card flex items-center gap-4 p-4 transition-shadow duration-200 hover:shadow-card-hover">
        <UserRoundCheck className="size-7 shrink-0 text-unisa-accent" aria-hidden="true" />
        <span className="grid">
          <span className="text-xs font-semibold text-unisa-muted">{t("Percakapan milik saya")}</span>
          <span className="font-heading text-[26px] leading-tight font-extrabold tabular-nums">{fmt.number(mine)}</span>
          <span className="text-[12.5px] text-unisa-muted">{t("Yang sedang Anda pegang dan belum selesai")}</span>
        </span>
      </Link>
    </section>
  );
}
