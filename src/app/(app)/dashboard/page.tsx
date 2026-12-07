import type { Metadata } from "next";
import Link from "next/link";
import { Check, Megaphone, Plus } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { getDashboardStats } from "@/server/dashboard/queries";
import { systemClock } from "@/server/adapters/clock";
import { asPeriod, greeting, healthAlerts, percentShares, rankByCount } from "@/domain/dashboard";
import { getAdminOverview, getIntegrationHealth, getStaffQueue } from "@/server/dashboard/monitoring";
import { HealthAlerts } from "@/components/health-alerts";
import { AdminOperations, StaffQueue } from "./operations";
import { CONSENT_LABEL, CONTACT_TYPE_LABEL, formatPhone, type ConsentStatus } from "@/domain/contacts";
import { ConsentBadge } from "@/components/consent-badge";
import { Panel } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getFormat, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Dashboard")} — UNISA WhatsApp Hub` };
}


/** Warna status Persetujuan (divalidasi untuk buta warna; selalu disertai label & angka). */
const CONSENT_COLOR: Record<ConsentStatus, string> = { opted_in: "#008f5a", opted_out: "#fe5c73", unknown: "#8e9aa2" };
const CONSENT_ORDER: ConsentStatus[] = ["opted_in", "unknown", "opted_out"];

/** Kartu angka bergaya kartu statistik template: label, angka besar, dan batang porsi. */
function StatTile({ href, label, value, note, share, bar }: { href: string; label: string; value: string; note: string; share: number; bar: string }) {
  return (
    <Link href={href} className="unisa-card group grid gap-2 p-4 transition-shadow duration-200 hover:shadow-card-hover">
      <span className="text-xs font-semibold text-unisa-muted">{label}</span>
      <span className="font-heading text-[26px] leading-tight font-extrabold tabular-nums">{value}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-unisa-canvas" aria-hidden="true">
        <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />
      </span>
      <span className="text-[12.5px] text-unisa-muted group-hover:text-unisa-accent">{note}</span>
    </Link>
  );
}

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const t = await getT();
  const fmt = await getFormat();
  const number = fmt.number;
  const user = await getCurrentUser();
  const stats = await getDashboardStats();
  const now = systemClock.now();
  const period = asPeriod((await searchParams).periode);
  const isAdmin = user.role === "admin";
  const [overview, health, queue] = await Promise.all([
    isAdmin ? getAdminOverview(period, now) : null,
    isAdmin ? getIntegrationHealth() : null,
    isAdmin ? null : getStaffQueue(user.id, now),
  ]);
  const alerts = health
    ? healthAlerts({
        now,
        lastHeartbeatAt: health.lastHeartbeatAt,
        lastWebhookAt: health.lastWebhookAt,
        alertHours: health.webhookAlertHours,
        hasWhatsappAccount: health.whatsappAccounts > 0,
        eventsFailed24h: health.eventsFailed24h,
      })
    : [];
  const firstName = user.name.split(/\s+/)[0] ?? user.name;

  const consentShares = percentShares(CONSENT_ORDER.map((s) => stats.byConsent[s]));
  const programs = rankByCount(stats.programs);
  const steps = [
    { done: stats.programs.length > 0, label: t("Daftar Program Studi"), detail: t("{n} Program Studi aktif", { n: number(stats.programs.length) }), href: "/knowledge" },
    { done: stats.total > 0, label: t("Kontak pertama"), detail: stats.total > 0 ? t("{n} Kontak tersimpan", { n: number(stats.total) }) : t("Tambahkan Calon Mahasiswa atau Mahasiswa Baru"), href: "/contacts/new" },
    { done: stats.labelCount > 0, label: t("Label untuk mengelompokkan Kontak"), detail: stats.labelCount > 0 ? t("{n} label", { n: number(stats.labelCount) }) : t("Misalnya asal acara atau sekolah"), href: "/labels" },
    health && health.whatsappAccounts > 0
      ? { done: true, label: t("Hubungkan nomor WhatsApp resmi"), detail: t("{n} nomor terhubung", { n: number(health.whatsappAccounts) }), href: "/settings/integrations" }
      : { done: false, label: t("Hubungkan nomor WhatsApp resmi"), detail: t("Tersedia setelah koneksi Kirimdev dibuat"), href: null },
    { done: false, label: t("Template pesan & Kampanye pertama"), detail: t("Tersedia setelah WhatsApp terhubung"), href: null },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <>
      <section className="unisa-card flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-5">
        <div className="grid max-w-[46rem] gap-1.5">
          <span className="w-fit rounded-full bg-unisa-mint px-2.5 py-0.5 text-xs font-semibold text-unisa-accent">
            {t(greeting(now))}, {firstName}
          </span>
          <h1 className="text-[22px] leading-tight font-extrabold">{t("Dashboard WhatsApp Hub")}</h1>
          <p className="text-[13px] text-unisa-muted">
            {t("{n} Kontak tersimpan.", { n: number(stats.total) })}{" "}
            {stats.byConsent.unknown > 0
              ? t("{n} Kontak belum punya data Persetujuan, jadi belum bisa menerima promosi.", { n: number(stats.byConsent.unknown) })
              : t("Kampanye Promosi hanya dikirim ke Kontak yang Setuju. Kontak yang Berhenti Berlangganan tidak pernah dihubungi.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/contacts/new" className={buttonVariants()}>
            <Plus aria-hidden="true" /> {t("Tambah Kontak")}</Link>
          {user.role === "admin" ? (
            <Link href="/campaigns/new" className={buttonVariants({ variant: "mesh" })}>
              <Megaphone aria-hidden="true" /> {t("Buat Kampanye")}</Link>
          ) : null}
          {stats.byConsent.unknown > 0 ? (
            <Link href="/contacts?persetujuan=unknown" className={buttonVariants({ variant: "outline" })}>
              {t("Lengkapi Persetujuan")}</Link>
          ) : null}
        </div>
      </section>

      {isAdmin ? <HealthAlerts alerts={alerts} linkToIntegrations /> : null}
      {overview ? <AdminOperations overview={overview} period={period} /> : null}
      {queue ? <StaffQueue waiting={queue.waiting} mine={queue.mine} /> : null}

      <div className="grid grid-cols-4 gap-4 max-[1180px]:grid-cols-2 max-[560px]:gap-3">
        <StatTile
          href="/contacts?jenis=calon_mahasiswa&persetujuan=opted_in"
          label={t("Siap menerima Kampanye Promosi")}
          value={number(stats.promotable)}
          note={t("Calon Mahasiswa yang Setuju, dari {n}", { n: number(stats.byType.calon_mahasiswa) })}
          share={share(stats.promotable, stats.byType.calon_mahasiswa)}
          bar="bg-unisa-green"
        />
        <StatTile href="/contacts?jenis=calon_mahasiswa" label={t("Calon Mahasiswa")} value={number(stats.byType.calon_mahasiswa)} note={t("{p}% dari semua Kontak", { p: share(stats.byType.calon_mahasiswa, stats.total) })} share={share(stats.byType.calon_mahasiswa, stats.total)} bar="bg-unisa-gold" />
        <StatTile href="/contacts?jenis=mahasiswa_baru" label={t("Mahasiswa Baru")} value={number(stats.byType.mahasiswa_baru)} note={t("{p}% dari semua Kontak", { p: share(stats.byType.mahasiswa_baru, stats.total) })} share={share(stats.byType.mahasiswa_baru, stats.total)} bar="bg-unisa-green-dark dark:bg-unisa-lime" />
        <StatTile href="/contacts?persetujuan=opted_out" label={t("Berhenti Berlangganan")} value={number(stats.byConsent.opted_out)} note={t("Tidak menerima Kampanye apa pun")} share={share(stats.byConsent.opted_out, stats.total)} bar="bg-unisa-pink" />
      </div>

      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 max-[1180px]:grid-cols-1">
        <Panel aria-labelledby="judul-persetujuan" className="grid content-start gap-5">
          <div>
            <h2 id="judul-persetujuan" className="text-[17px] font-extrabold">
              {t("Status Persetujuan")}</h2>
            <p className="text-[13px] text-unisa-muted">{t("Dari {n} Kontak", { n: number(stats.total) })}</p>
          </div>
          {stats.total === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">{t("Belum ada Kontak. Status Persetujuan muncul di sini setelah Kontak pertama ditambahkan.")}</p>
          ) : (
            <>
              <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={CONSENT_ORDER.map((s, i) => `${t(CONSENT_LABEL[s])} ${consentShares[i]}%`).join(", ")}>
                {CONSENT_ORDER.map((s) =>
                  stats.byConsent[s] > 0 ? (
                    <span key={s} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: stats.byConsent[s], background: CONSENT_COLOR[s] }} title={`${t(CONSENT_LABEL[s])}: ${number(stats.byConsent[s])}`} />
                  ) : null,
                )}
              </div>
              <ul className="grid gap-1">
                {CONSENT_ORDER.map((s, i) => (
                  <li key={s}>
                    <Link href={`/contacts?persetujuan=${s}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-[14px] hover:bg-unisa-canvas">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: CONSENT_COLOR[s] }} aria-hidden="true" />
                      <span className="font-medium">{t(CONSENT_LABEL[s])}</span>
                      <span className="ml-auto font-semibold tabular-nums">{number(stats.byConsent[s])}</span>
                      <span className="w-11 text-right text-[13px] text-unisa-muted tabular-nums">{consentShares[i]}%</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel aria-labelledby="judul-prodi" className="grid content-start gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="judul-prodi" className="text-[17px] font-extrabold">
              {t("Kontak per Program Studi")}</h2>
            {user.role === "admin" ? (
              <Link href="/knowledge" className="text-[13px] font-semibold text-unisa-accent hover:underline">
                {t("Kelola Program Studi")}</Link>
            ) : null}
          </div>
          {programs.length === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">{t("Belum ada Program Studi.")}</p>
          ) : (
            <ul className="grid gap-2.5">
              {programs.map((p) => (
                <li key={p.id}>
                  <Link href={`/contacts?prodi=${p.id}`} className="group grid grid-cols-[minmax(0,190px)_minmax(0,1fr)_3rem] items-center gap-3 text-[13.5px] max-[560px]:grid-cols-[minmax(0,1fr)_3rem]" title={`${p.label}: ${number(p.count)} Kontak`}>
                    <span className="truncate font-medium group-hover:text-unisa-accent">{p.label}</span>
                    <span className="h-2.5 rounded-full bg-unisa-canvas max-[560px]:col-span-2 max-[560px]:row-start-2">
                      <span className="block h-full rounded-full bg-unisa-green transition-[width] group-hover:bg-unisa-green-dark" style={{ width: `${p.width}%` }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums max-[560px]:col-start-2 max-[560px]:row-start-1">{number(p.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {stats.withoutProgram > 0 ? (
            <p className="border-t border-unisa-border pt-3 text-[13px] text-unisa-muted">{t("{n} Kontak belum memilih Program Studi.", { n: number(stats.withoutProgram) })}</p>
          ) : null}
        </Panel>
      </div>

      <div className={`grid gap-4 ${user.role === "admin" ? "grid-cols-[minmax(0,7fr)_minmax(0,5fr)] max-[1180px]:grid-cols-1" : ""}`}>
        <Panel aria-labelledby="judul-terbaru" className="grid content-start gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="judul-terbaru" className="text-[17px] font-extrabold">
              {t("Kontak terbaru")}</h2>
            <Link href="/contacts" className="text-[13px] font-semibold text-unisa-accent hover:underline">
              {t("Semua Kontak")}</Link>
          </div>
          {stats.recent.length === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">{t("Belum ada Kontak.")}</p>
          ) : (
            <ul className="grid">
              {stats.recent.map((c) => (
                <li key={c.id} className="border-b border-unisa-border last:border-0">
                  <Link href={`/contacts/${c.id}`} className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-unisa-canvas">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-unisa-mint text-[12.5px] font-bold text-unisa-accent" aria-hidden="true">
                      {(c.name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-[14px] font-semibold">{c.name || formatPhone(c.phoneE164)}</span>
                      <span className="truncate text-[12.5px] text-unisa-muted">
                        {t(CONTACT_TYPE_LABEL[c.contactType])}
                        {c.program ? `, ${c.program}` : ""}
                      </span>
                    </span>
                    <ConsentBadge status={c.consentStatus} className="max-[560px]:hidden" />
                    <span className="w-14 text-right text-[12.5px] text-unisa-muted">{fmt.date(c.createdAt, "dayMonth")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {user.role === "admin" ? (
          <Panel aria-labelledby="judul-persiapan" className="grid content-start gap-4">
            <div>
              <h2 id="judul-persiapan" className="text-[17px] font-extrabold">
                {t("Persiapan")}</h2>
              <p className="text-[13px] text-unisa-muted">
                {t("{done} dari {total} langkah selesai", { done: doneCount, total: steps.length })}
              </p>
              <div className="mt-3 h-1.5 rounded-full bg-unisa-canvas">
                <div className="h-full rounded-full bg-unisa-green" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </div>
            </div>
            <ol className="grid gap-1">
              {steps.map((step) => {
                const body = (
                  <>
                    <span
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${step.done ? "border-unisa-green bg-unisa-green text-white" : "border-unisa-border bg-unisa-surface"}`}
                      aria-hidden="true"
                    >
                      {step.done ? <Check size={14} strokeWidth={3} /> : null}
                    </span>
                    <span className="grid">
                      <span className={`text-[14px] font-semibold ${step.done ? "text-unisa-muted" : ""}`}>
                        {step.label}
                        <span className="sr-only">{step.done ? ` (${t("selesai")})` : ` (${t("belum")})`}</span>
                      </span>
                      <span className="text-[12.5px] text-unisa-muted">{step.detail}</span>
                    </span>
                  </>
                );
                return (
                  <li key={step.label}>
                    {step.href ? (
                      <Link href={step.href} className="flex gap-3 rounded-lg px-2 py-2 hover:bg-unisa-canvas">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex gap-3 px-2 py-2 opacity-80">{body}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </Panel>
        ) : null}
      </div>
    </>
  );
}
