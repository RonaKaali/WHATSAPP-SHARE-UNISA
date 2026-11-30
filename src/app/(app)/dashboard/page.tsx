import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Check, GraduationCap, Plus, UserPlus, UserRoundX, UsersRound } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { getDashboardStats } from "@/server/dashboard/queries";
import { systemClock } from "@/server/adapters/clock";
import { greeting, percentShares, rankByCount } from "@/domain/dashboard";
import { CONSENT_LABEL, CONTACT_TYPE_LABEL, formatPhone, type ConsentStatus } from "@/domain/contacts";
import { ConsentBadge } from "@/components/consent-badge";
import { Panel } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Ringkasan — UNISA WhatsApp Hub" };

const number = (n: number) => n.toLocaleString("id-ID");
const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

/** Warna status Persetujuan (divalidasi untuk buta warna; selalu disertai label & angka). */
const CONSENT_COLOR: Record<ConsentStatus, string> = { opted_in: "#008f5a", opted_out: "#c2410c", unknown: "#7f8a91" };
const CONSENT_ORDER: ConsentStatus[] = ["opted_in", "unknown", "opted_out"];

/** Daun dari logo UNISA, dipakai sekali sebagai aksen panel utama. */
function Leaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 200" className={className} aria-hidden="true">
      <path d="M60 4C96 52 112 98 100 140c-8 30-26 50-40 56C46 190 28 170 20 140 8 98 24 52 60 4Z" fill="currentColor" />
    </svg>
  );
}

function StatTile({ href, label, value, note, icon, tone = "green" }: { href: string; label: string; value: number; note: string; icon: ReactNode; tone?: "green" | "gold" | "danger" }) {
  const iconTone = { green: "bg-unisa-mint text-unisa-green-dark", gold: "bg-unisa-gold-soft text-[#8a6d14]", danger: "bg-unisa-danger-soft text-unisa-danger" }[tone];
  return (
    <Link
      href={href}
      className="group grid grid-cols-[1fr_auto] gap-x-3 rounded-2xl border border-unisa-border bg-white p-5 transition-colors hover:border-unisa-green/40 max-[560px]:p-4"
    >
      <span className="text-[13px] font-semibold text-unisa-muted">{label}</span>
      <span className={`row-span-2 grid size-11 place-items-center rounded-xl max-[560px]:size-9 ${iconTone}`}>{icon}</span>
      <span className="text-[32px] leading-tight font-bold tracking-[-0.02em] tabular-nums max-[560px]:text-[26px]">{number(value)}</span>
      <span className="col-span-2 mt-1 text-[12.5px] text-unisa-muted group-hover:text-unisa-green-dark">{note}</span>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const stats = await getDashboardStats();
  const now = systemClock.now();
  const firstName = user.name.split(/\s+/)[0] ?? user.name;

  const consentShares = percentShares(CONSENT_ORDER.map((s) => stats.byConsent[s]));
  const programs = rankByCount(stats.programs);
  const steps = [
    { done: stats.programs.length > 0, label: "Daftar Program Studi", detail: `${number(stats.programs.length)} Program Studi aktif`, href: "/knowledge" },
    { done: stats.total > 0, label: "Kontak pertama", detail: stats.total > 0 ? `${number(stats.total)} Kontak tersimpan` : "Tambahkan Calon Mahasiswa atau Mahasiswa Baru", href: "/contacts/new" },
    { done: stats.labelCount > 0, label: "Label untuk mengelompokkan Kontak", detail: stats.labelCount > 0 ? `${number(stats.labelCount)} label` : "Misalnya asal acara atau sekolah", href: "/labels" },
    { done: false, label: "Hubungkan nomor WhatsApp resmi", detail: "Tersedia setelah koneksi Kirimdev dibuat", href: null },
    { done: false, label: "Template pesan & Kampanye pertama", detail: "Tersedia setelah WhatsApp terhubung", href: null },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <>
      {/* Panel utama: satu-satunya elemen tegas di halaman ini. */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-unisa-green-deep px-8 py-8 text-white max-[860px]:px-5 max-[860px]:py-6">
        <Leaf className="pointer-events-none absolute -top-10 right-10 -z-10 h-[300px] text-unisa-lime/12 max-[860px]:right-[-40px] max-[860px]:h-[220px]" />
        <Leaf className="pointer-events-none absolute right-48 bottom-[-70px] -z-10 h-[160px] rotate-[35deg] text-white/6 max-[860px]:hidden" />
        <p className="text-[15px] text-white/75">
          {greeting(now)}, {firstName}.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-2">
          <span className="text-[64px] leading-none font-bold tracking-[-0.03em] text-unisa-lime tabular-nums max-[860px]:text-[48px]">{number(stats.promotable)}</span>
          <p className="max-w-[30ch] pb-1.5 text-[19px] leading-snug font-semibold max-[860px]:text-[17px]">Calon Mahasiswa sudah Setuju menerima Kampanye Promosi</p>
        </div>
        <p className="mt-3 max-w-[62ch] text-[14px] text-white/70">
          {stats.byConsent.unknown > 0
            ? `${number(stats.byConsent.unknown)} Kontak belum punya data Persetujuan, jadi belum bisa menerima promosi. Lengkapi dari halaman Kontak.`
            : "Kampanye Promosi hanya dikirim ke Kontak yang Setuju. Kontak yang Berhenti Berlangganan tidak pernah dihubungi."}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/contacts/new" className={buttonVariants({ size: "lg", className: "bg-unisa-lime text-unisa-green-deep hover:bg-white" })}>
            <Plus aria-hidden="true" /> Tambah Kontak
          </Link>
          {stats.byConsent.unknown > 0 ? (
            <Link href="/contacts?persetujuan=unknown" className={buttonVariants({ size: "lg", variant: "ghost", className: "text-white ring-1 ring-white/30 hover:bg-white/10 hover:text-white" })}>
              Lengkapi Persetujuan
            </Link>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-4 gap-4 max-[1180px]:grid-cols-2 max-[560px]:gap-3">
        <StatTile href="/contacts" label="Semua Kontak" value={stats.total} note="Lihat semua Kontak" icon={<UsersRound size={20} aria-hidden="true" />} />
        <StatTile href="/contacts?jenis=calon_mahasiswa" label="Calon Mahasiswa" value={stats.byType.calon_mahasiswa} note="Sasaran Kampanye Promosi" icon={<UserPlus size={20} aria-hidden="true" />} tone="gold" />
        <StatTile href="/contacts?jenis=mahasiswa_baru" label="Mahasiswa Baru" value={stats.byType.mahasiswa_baru} note="Sasaran Kampanye Informasi" icon={<GraduationCap size={20} aria-hidden="true" />} />
        <StatTile href="/contacts?persetujuan=opted_out" label="Berhenti Berlangganan" value={stats.byConsent.opted_out} note="Tidak menerima Kampanye apa pun" icon={<UserRoundX size={20} aria-hidden="true" />} tone="danger" />
      </div>

      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 max-[1180px]:grid-cols-1">
        <Panel aria-labelledby="judul-persetujuan" className="grid content-start gap-5">
          <div>
            <h2 id="judul-persetujuan" className="text-[17px] font-bold">
              Status Persetujuan
            </h2>
            <p className="text-[13px] text-unisa-muted">Dari {number(stats.total)} Kontak</p>
          </div>
          {stats.total === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">Belum ada Kontak. Status Persetujuan muncul di sini setelah Kontak pertama ditambahkan.</p>
          ) : (
            <>
              <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={CONSENT_ORDER.map((s, i) => `${CONSENT_LABEL[s]} ${consentShares[i]}%`).join(", ")}>
                {CONSENT_ORDER.map((s) =>
                  stats.byConsent[s] > 0 ? (
                    <span key={s} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: stats.byConsent[s], background: CONSENT_COLOR[s] }} title={`${CONSENT_LABEL[s]}: ${number(stats.byConsent[s])}`} />
                  ) : null,
                )}
              </div>
              <ul className="grid gap-1">
                {CONSENT_ORDER.map((s, i) => (
                  <li key={s}>
                    <Link href={`/contacts?persetujuan=${s}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-[14px] hover:bg-unisa-canvas">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: CONSENT_COLOR[s] }} aria-hidden="true" />
                      <span className="font-medium">{CONSENT_LABEL[s]}</span>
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
            <h2 id="judul-prodi" className="text-[17px] font-bold">
              Kontak per Program Studi
            </h2>
            {user.role === "admin" ? (
              <Link href="/knowledge" className="text-[13px] font-semibold text-unisa-green-dark hover:underline">
                Kelola Program Studi
              </Link>
            ) : null}
          </div>
          {programs.length === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">Belum ada Program Studi.</p>
          ) : (
            <ul className="grid gap-2.5">
              {programs.map((p) => (
                <li key={p.id}>
                  <Link href={`/contacts?prodi=${p.id}`} className="group grid grid-cols-[minmax(0,190px)_minmax(0,1fr)_3rem] items-center gap-3 text-[13.5px] max-[560px]:grid-cols-[minmax(0,1fr)_3rem]" title={`${p.label}: ${number(p.count)} Kontak`}>
                    <span className="truncate font-medium group-hover:text-unisa-green-dark">{p.label}</span>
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
            <p className="border-t border-unisa-border pt-3 text-[13px] text-unisa-muted">{number(stats.withoutProgram)} Kontak belum memilih Program Studi.</p>
          ) : null}
        </Panel>
      </div>

      <div className={`grid gap-4 ${user.role === "admin" ? "grid-cols-[minmax(0,7fr)_minmax(0,5fr)] max-[1180px]:grid-cols-1" : ""}`}>
        <Panel aria-labelledby="judul-terbaru" className="grid content-start gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="judul-terbaru" className="text-[17px] font-bold">
              Kontak terbaru
            </h2>
            <Link href="/contacts" className="text-[13px] font-semibold text-unisa-green-dark hover:underline">
              Semua Kontak
            </Link>
          </div>
          {stats.recent.length === 0 ? (
            <p className="text-[13.5px] text-unisa-muted">Belum ada Kontak.</p>
          ) : (
            <ul className="grid">
              {stats.recent.map((c) => (
                <li key={c.id} className="border-b border-unisa-border last:border-0">
                  <Link href={`/contacts/${c.id}`} className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-unisa-canvas">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-unisa-mint text-[12.5px] font-bold text-unisa-green-dark" aria-hidden="true">
                      {(c.name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-[14px] font-semibold">{c.name || formatPhone(c.phoneE164)}</span>
                      <span className="truncate text-[12.5px] text-unisa-muted">
                        {CONTACT_TYPE_LABEL[c.contactType]}
                        {c.program ? `, ${c.program}` : ""}
                      </span>
                    </span>
                    <ConsentBadge status={c.consentStatus} className="max-[560px]:hidden" />
                    <span className="w-14 text-right text-[12.5px] text-unisa-muted">{shortDate.format(new Date(c.createdAt))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {user.role === "admin" ? (
          <Panel aria-labelledby="judul-persiapan" className="grid content-start gap-4">
            <div>
              <h2 id="judul-persiapan" className="text-[17px] font-bold">
                Persiapan
              </h2>
              <p className="text-[13px] text-unisa-muted">
                {doneCount} dari {steps.length} langkah selesai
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
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${step.done ? "border-unisa-green bg-unisa-green text-white" : "border-unisa-border bg-white"}`}
                      aria-hidden="true"
                    >
                      {step.done ? <Check size={14} strokeWidth={3} /> : null}
                    </span>
                    <span className="grid">
                      <span className={`text-[14px] font-semibold ${step.done ? "text-unisa-muted" : ""}`}>
                        {step.label}
                        <span className="sr-only">{step.done ? " (selesai)" : " (belum)"}</span>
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
