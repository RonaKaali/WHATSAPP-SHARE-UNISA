/**
 * Persentase bulat yang jumlahnya tepat 100 (metode sisa terbesar).
 * Bagian yang berisi tidak ditampilkan 0% selama masih bisa diambil dari bagian terbesar.
 */
export function percentShares(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((c) => (c / total) * 100);
  const shares = exact.map(Math.floor);
  let missing = 100 - shares.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of byRemainder) {
    if (missing <= 0) break;
    shares[i]! += 1;
    missing -= 1;
  }
  for (let i = 0; i < counts.length; i++) {
    if (counts[i]! > 0 && shares[i] === 0) {
      const largest = shares.indexOf(Math.max(...shares));
      if (shares[largest]! > 1) {
        shares[largest]! -= 1;
        shares[i] = 1;
      }
    }
  }
  return shares;
}

export type RankedItem<T> = T & { width: number };

/** Terbanyak dulu (seri menurut label); `width` = persen panjang batang relatif terhadap yang terbanyak. */
export function rankByCount<T extends { label: string; count: number }>(items: T[]): RankedItem<T>[] {
  const max = Math.max(0, ...items.map((i) => i.count));
  return [...items]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "id"))
    .map((item) => ({ ...item, width: max === 0 ? 0 : Math.round((item.count / max) * 100) }));
}

const jakartaHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" });

/** Sapaan menurut jam WIB: pagi 04–10, siang 11–14, sore 15–17, malam selebihnya. */
export function greeting(now: Date): string {
  const hour = Number(jakartaHour.format(now));
  if (hour >= 4 && hour <= 10) return "Selamat pagi";
  if (hour >= 11 && hour <= 14) return "Selamat siang";
  if (hour >= 15 && hour <= 17) return "Selamat sore";
  return "Selamat malam";
}

// --- Pemantauan (Fase 13) -----------------------------------------------------------------------

const WIB_OFFSET_MS = 7 * 3_600_000;

export const PERIODS = ["hari", "7hari", "30hari", "bulan"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABEL: Record<Period, string> = { hari: "Hari ini", "7hari": "7 hari", "30hari": "30 hari", bulan: "Bulan ini" };
export const asPeriod = (v: unknown): Period => ((PERIODS as readonly unknown[]).includes(v) ? (v as Period) : "7hari");

/** Awal hari (00.00 WIB) dari `now`, sebagai Date UTC. */
function wibDayStart(now: Date): Date {
  const local = new Date(now.getTime() + WIB_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - WIB_OFFSET_MS);
}

/** Awal bulan berjalan (tanggal 1, 00.00 WIB). Dipakai untuk biaya AI bulan ini. */
export function wibMonthStart(now: Date): Date {
  const local = new Date(now.getTime() + WIB_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - WIB_OFFSET_MS);
}

/** Awal periode Dashboard dalam WIB. "7 hari" = hari ini dan 6 hari sebelumnya. */
export function periodStart(period: Period, now: Date): Date {
  if (period === "bulan") return wibMonthStart(now);
  const days = period === "hari" ? 0 : period === "7hari" ? 6 : 29;
  return new Date(wibDayStart(now).getTime() - days * 86_400_000);
}

/** Tingkat balasan Kampanye dalam persen bulat; null bila belum ada yang terkirim. */
export function replyRate(replied: number, sent: number): number | null {
  return sent > 0 ? Math.round((Math.min(replied, sent) / sent) * 100) : null;
}

/** Runner dianggap berhenti bila tidak ada heartbeat selama ini. */
export const RUNNER_STALE_MINUTES = 2;

export type HealthAlert = { kind: "runner_stopped" | "runner_never" | "webhook_silent" | "webhook_never" | "events_failed"; minutes?: number; hours?: number; count?: number };

/**
 * Peringatan gangguan: runner tidak berjalan > 2 menit, tidak ada webhook dalam `alertHours` jam (hanya bila nomor
 * WhatsApp sudah didaftarkan), dan event webhook gagal dalam 24 jam.
 */
export function healthAlerts(input: {
  now: Date;
  lastHeartbeatAt: string | null;
  lastWebhookAt: string | null;
  alertHours: number;
  hasWhatsappAccount: boolean;
  eventsFailed24h: number;
}): HealthAlert[] {
  const alerts: HealthAlert[] = [];
  const minutesSince = (iso: string) => Math.floor((input.now.getTime() - new Date(iso).getTime()) / 60_000);
  if (!input.lastHeartbeatAt) alerts.push({ kind: "runner_never" });
  else if (minutesSince(input.lastHeartbeatAt) > RUNNER_STALE_MINUTES) alerts.push({ kind: "runner_stopped", minutes: minutesSince(input.lastHeartbeatAt) });
  if (input.hasWhatsappAccount) {
    if (!input.lastWebhookAt) alerts.push({ kind: "webhook_never" });
    else if (minutesSince(input.lastWebhookAt) >= input.alertHours * 60) alerts.push({ kind: "webhook_silent", hours: Math.floor(minutesSince(input.lastWebhookAt) / 60) });
  }
  if (input.eventsFailed24h > 0) alerts.push({ kind: "events_failed", count: input.eventsFailed24h });
  return alerts;
}
