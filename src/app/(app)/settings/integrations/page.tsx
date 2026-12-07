import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { Notice } from "@/components/notice";
import { systemClock } from "@/server/adapters/clock";
import { asWebhookStatus, getIntegrationHealth, listWebhookEvents, WEBHOOK_PAGE_SIZE, WEBHOOK_STATUSES, type WebhookStatus } from "@/server/dashboard/monitoring";
import { healthAlerts, RUNNER_STALE_MINUTES } from "@/domain/dashboard";
import { PageHeader, Panel } from "@/components/page-header";
import { HealthAlerts } from "@/components/health-alerts";
import { getFormat, getT } from "@/i18n/server";
import { AlertHoursForm, ReprocessButton, TestKeyButton } from "./integrations-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Integrasi")} — UNISA WhatsApp Hub` };
}

const STATUS_LABEL: Record<WebhookStatus, string> = { received: "Menunggu proses", processed: "Diproses", ignored: "Diabaikan", failed: "Gagal" };
const STATUS_STYLE: Record<WebhookStatus, string> = {
  received: "bg-unisa-gold-soft text-unisa-gold-text",
  processed: "bg-unisa-mint text-unisa-accent",
  ignored: "bg-unisa-canvas text-unisa-muted",
  failed: "bg-unisa-danger-soft text-unisa-danger",
};

function Fact({ label, value, tone = "normal", hint }: { label: string; value: string; tone?: "normal" | "good" | "bad"; hint?: string }) {
  const color = tone === "good" ? "text-unisa-accent" : tone === "bad" ? "text-unisa-danger" : "";
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs font-semibold text-unisa-muted">{label}</dt>
      <dd className={`text-[15px] font-bold tabular-nums ${color}`}>{value}</dd>
      {hint ? <dd className="text-xs text-unisa-muted">{hint}</dd> : null}
    </div>
  );
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ status?: string; sebelum?: string }> }) {
  await requireAdmin();
  const t = await getT();
  const fmt = await getFormat();
  const sp = await searchParams;
  const status = asWebhookStatus(sp.status);
  const before = sp.sebelum && /^\d+$/.test(sp.sebelum) ? Number(sp.sebelum) : null;
  const now = systemClock.now();
  const supabase = await createClient();
  const [health, events, pause] = await Promise.all([
    getIntegrationHealth(),
    listWebhookEvents(status, before),
    supabase.schema("sistem").from("ai_settings").select("runner_paused_until").maybeSingle(),
  ]);
  const pausedUntil = pause.data?.runner_paused_until && new Date(pause.data.runner_paused_until) > now ? pause.data.runner_paused_until : null;
  const alerts = healthAlerts({
    now,
    lastHeartbeatAt: health.lastHeartbeatAt,
    lastWebhookAt: health.lastWebhookAt,
    alertHours: health.webhookAlertHours,
    hasWhatsappAccount: health.whatsappAccounts > 0,
    eventsFailed24h: health.eventsFailed24h,
  });
  const runnerOk = Boolean(health.lastHeartbeatAt) && !alerts.some((a) => a.kind === "runner_stopped" || a.kind === "runner_never");
  const when = (iso: string | null) => (iso ? fmt.date(iso, "mediumTime") : t("Belum pernah"));
  const hasKirimdev = Boolean(process.env.KIRIMDEV_API_KEY?.trim());
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const hasWebhookSecret = Boolean(process.env.KIRIMDEV_WEBHOOK_SECRETS?.trim());
  const filterHref = (s: WebhookStatus | null) => (s ? `/settings/integrations?status=${s}#log` : "/settings/integrations#log");
  const nextHref = events.length === WEBHOOK_PAGE_SIZE ? `/settings/integrations?${status ? `status=${status}&` : ""}sebelum=${events[events.length - 1]!.id}#log` : null;

  return (
    <>
      <PageHeader title={t("Integrasi")} description={t("Status koneksi Kirimdev, OpenRouter, webhook, dan job runner.")} />
      {pausedUntil ? (
        <Notice tone="warning">{t("Job runner sedang dijeda selama test otomatis berjalan, paling lama sampai {jam}. Setelah itu berjalan lagi sendiri.", { jam: fmt.date(pausedUntil, "time") })}</Notice>
      ) : null}
      <HealthAlerts alerts={alerts} />

      <div className="grid grid-cols-2 gap-4 max-[1000px]:grid-cols-1">
        <Panel aria-labelledby="judul-kirimdev" className="grid content-start gap-4">
          <div>
            <h2 id="judul-kirimdev" className="text-[17px] font-extrabold">Kirimdev (WhatsApp)</h2>
            <p className="text-[13px] text-unisa-muted">{t("Mengirim pesan dan menerima webhook pesan masuk & status.")}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <Fact label={t("API key")} value={hasKirimdev ? t("Terpasang") : t("Belum dipasang")} tone={hasKirimdev ? "good" : "bad"} />
            <Fact label={t("Secret webhook")} value={hasWebhookSecret ? t("Terpasang") : t("Belum dipasang")} tone={hasWebhookSecret ? "good" : "bad"} />
            <Fact label={t("Nomor WhatsApp terdaftar")} value={fmt.number(health.whatsappAccounts)} tone={health.whatsappAccounts > 0 ? "good" : "bad"} />
            <Fact label={t("Webhook terakhir")} value={when(health.lastWebhookAt)} />
            <Fact label={t("Event gagal (24 jam)")} value={fmt.number(health.eventsFailed24h)} tone={health.eventsFailed24h > 0 ? "bad" : "normal"} />
            <Fact label={t("Event diabaikan (24 jam)")} value={fmt.number(health.eventsIgnored24h)} hint={t("Mis. nomor luar negeri atau status pesan dari luar aplikasi.")} />
          </dl>
          <TestKeyButton target="kirimdev" />
        </Panel>

        <Panel aria-labelledby="judul-openrouter" className="grid content-start gap-4">
          <div>
            <h2 id="judul-openrouter" className="text-[17px] font-extrabold">OpenRouter (AI)</h2>
            <p className="text-[13px] text-unisa-muted">{t("Model AI untuk Uji coba AI dan Balasan AI Otomatis.")}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <Fact label={t("API key")} value={hasOpenRouter ? t("Terpasang") : t("Belum dipasang")} tone={hasOpenRouter ? "good" : "bad"} />
          </dl>
          <TestKeyButton target="openrouter" />
          <p className="text-xs text-unisa-muted">
            {t("Biaya AI bulan ini ada di Dashboard.")} <Link href="/settings/ai" className="font-semibold text-unisa-accent hover:underline">{t("Pengaturan AI")}</Link>
          </p>
        </Panel>

        <Panel aria-labelledby="judul-runner" className="grid content-start gap-4">
          <div>
            <h2 id="judul-runner" className="text-[17px] font-extrabold">{t("Job runner")}</h2>
            <p className="text-[13px] text-unisa-muted">{t("Dipicu cron Supabase tiap 10 detik. Dianggap berhenti bila diam lebih dari {n} menit.", { n: RUNNER_STALE_MINUTES })}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <Fact label={t("Status")} value={runnerOk ? t("Berjalan") : t("Berhenti")} tone={runnerOk ? "good" : "bad"} />
            <Fact label={t("Heartbeat terakhir")} value={when(health.lastHeartbeatAt)} />
            <Fact label={t("Pekerjaan menunggu")} value={fmt.number(health.jobsWaiting)} />
            <Fact label={t("Pekerjaan gagal (24 jam)")} value={fmt.number(health.jobsFailed24h)} tone={health.jobsFailed24h > 0 ? "bad" : "normal"} />
          </dl>
        </Panel>

        <Panel aria-labelledby="judul-ambang" className="grid content-start gap-4">
          <div>
            <h2 id="judul-ambang" className="text-[17px] font-extrabold">{t("Ambang peringatan")}</h2>
            <p className="text-[13px] text-unisa-muted">{t("Peringatan muncul di Dashboard Admin dan halaman ini.")}</p>
          </div>
          <AlertHoursForm value={health.webhookAlertHours} />
        </Panel>
      </div>

      <Panel aria-labelledby="judul-log" id="log" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="judul-log" className="text-[17px] font-extrabold">{t("Log event webhook")}</h2>
            <p className="text-[13px] text-unisa-muted">{t("Event Gagal atau Diabaikan bisa diproses ulang, mis. setelah nomor WhatsApp didaftarkan.")}</p>
          </div>
          <nav aria-label={t("Saring status")} className="flex flex-wrap gap-1.5">
            {[null, ...WEBHOOK_STATUSES].map((s) => (
              <Link
                key={s ?? "semua"}
                href={filterHref(s)}
                aria-current={s === status ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${s === status ? "border-unisa-accent bg-unisa-mint text-unisa-accent" : "border-unisa-border hover:bg-unisa-canvas"}`}
              >
                {s ? t(STATUS_LABEL[s]) : t("Semua")}
              </Link>
            ))}
          </nav>
        </div>
        {events.length === 0 ? (
          <p className="text-[13.5px] text-unisa-muted">{status ? t("Tidak ada event dengan status ini.") : t("Belum ada event webhook.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="text-xs text-unisa-muted">
                <tr className="border-b border-unisa-border">
                  <th scope="col" className="py-2 pr-3 font-semibold">{t("Diterima")}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t("Jenis event")}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t("Status")}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t("Keterangan")}</th>
                  <th scope="col" className="py-2 font-semibold"><span className="sr-only">{t("Aksi")}</span></th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const s = asWebhookStatus(e.status) ?? "received";
                  return (
                    <tr key={e.id} className="border-b border-unisa-border/60 align-top">
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{fmt.date(e.receivedAt, "shortDateTime")}</td>
                      <td className="py-2.5 pr-3 font-mono text-[12.5px]">{e.eventType}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE[s]}`}>{t(STATUS_LABEL[s])}</span>
                      </td>
                      <td className="max-w-[420px] py-2.5 pr-3 break-words text-unisa-muted">{e.error ?? "—"}</td>
                      <td className="py-2.5">{s === "failed" || s === "ignored" ? <ReprocessButton id={e.id} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {nextHref || before ? (
          <div className="flex gap-3 text-[13px] font-semibold">
            {before ? <Link href={filterHref(status)} className="text-unisa-accent hover:underline">{t("Terbaru")}</Link> : null}
            {nextHref ? <Link href={nextHref} className="text-unisa-accent hover:underline">{t("Lebih lama")}</Link> : null}
          </div>
        ) : null}
      </Panel>
    </>
  );
}
