import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import type { HealthAlert } from "@/domain/dashboard";
import { getT } from "@/i18n/server";

/** Peringatan gangguan integrasi (Dashboard Admin & halaman Integrasi). Tidak tampil bila semuanya sehat. */
export async function HealthAlerts({ alerts, linkToIntegrations = false }: { alerts: HealthAlert[]; linkToIntegrations?: boolean }) {
  if (alerts.length === 0) return null;
  const t = await getT();
  const text = (a: HealthAlert) => {
    switch (a.kind) {
      case "runner_never":
        return t("Job runner belum pernah berjalan. Pesan masuk, balasan, dan Kampanye tidak diproses sampai cron Supabase aktif.");
      case "runner_stopped":
        return t("Job runner berhenti sejak {n} menit lalu. Pesan masuk, balasan, dan Kampanye tertahan.", { n: a.minutes ?? 0 });
      case "webhook_never":
        return t("Belum pernah ada webhook dari Kirimdev. Periksa langganan webhook dan secret-nya.");
      case "webhook_silent":
        return t("Tidak ada webhook dari Kirimdev selama {n} jam. Periksa koneksi nomor WhatsApp dan langganan webhook.", { n: a.hours ?? 0 });
      case "events_failed":
        return t("{n} event webhook gagal diproses dalam 24 jam terakhir.", { n: a.count ?? 0 });
    }
  };
  return (
    <section role="alert" aria-label={t("Peringatan gangguan")} className="grid gap-2 rounded-xl border border-unisa-danger/30 bg-unisa-danger-soft px-4 py-3.5 text-unisa-danger">
      <h2 className="flex items-center gap-2 text-[14px] font-bold">
        <TriangleAlert className="size-4" aria-hidden="true" /> {t("Peringatan gangguan")}
      </h2>
      <ul className="grid list-disc gap-1 pl-6 text-[13px]">
        {alerts.map((a) => (
          <li key={a.kind}>{text(a)}</li>
        ))}
      </ul>
      {linkToIntegrations ? (
        <Link href="/settings/integrations" className="w-fit text-[13px] font-semibold underline">
          {t("Buka halaman Integrasi")}
        </Link>
      ) : null}
    </section>
  );
}
