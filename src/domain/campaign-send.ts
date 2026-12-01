/**
 * Keputusan saat pengiriman pesan Kampanye ke satu penerima gagal (ADR 0006: kode error Kirimdev yang
 * terdokumentasi, ditambah kode dari rencana awal sebagai alias).
 */

export type SendFailureInput = {
  code: string;
  message: string;
  /** Status HTTP dari Kirimdev bila ada. */
  status?: number;
  retryAfterSeconds?: number;
  retryable: boolean;
};

export type SendFailureDecision =
  /** Penerima dikembalikan ke antrian; seluruh pengiriman menunggu `seconds`. */
  | { kind: "wait"; seconds: number; reason: "rate_limited" | "throttled" | "transient" }
  /** Penerima gagal. `retryable`: bisa dikirim ulang lewat "Kirim ulang yang gagal sementara". */
  | { kind: "fail"; retryable: boolean; optOut: boolean; pauseReason?: string }
  /** Penerima dikembalikan ke antrian; Kampanye dijeda dengan alasan untuk Admin. */
  | { kind: "pause"; reason: string };

const RATE_LIMITED = new Set(["rate_limit_exceeded", "rate_limited"]);
const THROTTLED = new Set(["app_rate_limited", "account_rate_limited", "130429", "131056"]);
const TRANSIENT = new Set(["network_error", "upstream_error", "whatsapp_upstream_error", "service_unavailable", "idempotency_in_progress", "api_error"]);
const OPT_OUT = new Set(["marketing_opted_out", "marketing_blocked_by_user", "131050"]);
const PERMANENT = new Set([
  "recipient_unavailable",
  "undeliverable",
  "131026",
  "consent_required",
  "customer_suspended",
  "contact_blocked",
  "policy_violation",
  "unsupported_message_type",
  "outside_24h_window",
  "invalid_field_value",
  "invalid_request_error",
]);
const TEMPLATE_PROBLEM = new Set(["template_not_found", "template_paused", "template_policy_violation", "flow_blocked", "132001", "132015", "132016"]);
const ACCOUNT_PROBLEM: Record<string, string> = {
  not_configured: "API key Kirimdev belum dipasang.",
  invalid_api_key: "API key Kirimdev ditolak. Periksa KIRIMDEV_API_KEY.",
  auth_expired: "Sambungan nomor WhatsApp di Kirimdev kedaluwarsa. Sambungkan ulang di dashboard Kirimdev.",
  permission_revoked: "Izin nomor WhatsApp di Kirimdev dicabut. Sambungkan ulang di dashboard Kirimdev.",
  account_restricted: "Akun WhatsApp Business dibatasi Meta. Periksa Meta Business Suite.",
  account_locked: "Akun WhatsApp Business dikunci Meta. Periksa Meta Business Suite.",
  subscription_inactive: "Langganan Kirimdev tidak aktif.",
};
const QUOTA = new Set(["quota_exceeded", "131048"]);

/** Jeda ulang bertahap untuk pembatasan laju dari WhatsApp: 30 d, 60 d, 120 d, … maksimal 15 menit. */
export function throttleBackoffSeconds(consecutive: number): number {
  return Math.min(30 * 2 ** Math.max(consecutive, 0), 900);
}

/** Retry-After × 1,0–1,25 (acak) agar banyak runner tidak serentak mencoba lagi. Tanpa Retry-After: 60 detik. */
export function retryAfterWithJitter(retryAfterSeconds: number | undefined, random: () => number): number {
  const base = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds : 60;
  return Math.ceil(base * (1 + 0.25 * Math.min(Math.max(random(), 0), 1)));
}

export function classifySendFailure(f: SendFailureInput, ctx: { consecutiveThrottles: number; random: () => number }): SendFailureDecision {
  const code = f.code;
  if (code.startsWith("template_param")) return { kind: "fail", retryable: false, optOut: false };
  if (code in ACCOUNT_PROBLEM) return { kind: "pause", reason: ACCOUNT_PROBLEM[code]! };
  if (TEMPLATE_PROBLEM.has(code)) {
    return { kind: "pause", reason: `Template tidak bisa dipakai (${code}). Sinkronkan Template; bila sudah disetujui lagi, lanjutkan Kampanye.` };
  }
  if (RATE_LIMITED.has(code) || f.status === 429) {
    return { kind: "wait", seconds: retryAfterWithJitter(f.retryAfterSeconds, ctx.random), reason: "rate_limited" };
  }
  if (THROTTLED.has(code)) return { kind: "wait", seconds: throttleBackoffSeconds(ctx.consecutiveThrottles), reason: "throttled" };
  if (QUOTA.has(code)) {
    return {
      kind: "fail",
      retryable: true,
      optOut: false,
      pauseReason: "Batas harian penerima WhatsApp tercapai. Lanjutkan besok, lalu tekan Kirim ulang yang gagal sementara.",
    };
  }
  if (OPT_OUT.has(code)) return { kind: "fail", retryable: false, optOut: true };
  if (PERMANENT.has(code)) return { kind: "fail", retryable: false, optOut: false };
  if (TRANSIENT.has(code) || (f.status ?? 0) >= 500) return { kind: "wait", seconds: 30, reason: "transient" };
  return { kind: "fail", retryable: f.retryable, optOut: false };
}

/** Penjelasan alasan gagal/dilewati untuk Admin. */
export const RECIPIENT_ERROR_LABEL: Record<string, string> = {
  marketing_opted_out: "Kontak menolak pesan promosi di WhatsApp",
  marketing_blocked_by_user: "Kontak memblokir pesan promosi",
  recipient_unavailable: "Nomor tidak terdaftar di WhatsApp",
  undeliverable: "Tidak bisa diantarkan",
  quota_exceeded: "Batas harian WhatsApp tercapai",
  consent_required: "Butuh persetujuan Kontak",
  contact_blocked: "Kontak diblokir",
  policy_violation: "Melanggar kebijakan WhatsApp",
  opted_out: "Berhenti Berlangganan",
  no_consent: "Belum ada Persetujuan",
  cancelled: "Kampanye dibatalkan",
};

export function recipientErrorLabel(code: string | null): string {
  if (!code) return "Gagal";
  if (code.startsWith("template_param")) return "Isian variabel ditolak WhatsApp";
  return RECIPIENT_ERROR_LABEL[code] ?? code;
}

/** Hitungan penerima Kampanye (kampanye.campaign_progress / kolom stats). "sent" sudah termasuk Terkirim & Dibaca. */
export type CampaignStats = {
  total: number;
  pending: number;
  queued: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  failedRetryable: number;
  skipped: number;
  replied: number;
};

export function parseCampaignStats(value: unknown): CampaignStats {
  const o = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const n = (k: string) => {
    const v = Number(o[k]);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  };
  return {
    total: n("total"),
    pending: n("pending"),
    queued: n("queued"),
    sent: n("sent"),
    delivered: n("delivered"),
    read: n("read"),
    failed: n("failed"),
    failedRetryable: n("failed_retryable"),
    skipped: n("skipped"),
    replied: n("replied"),
  };
}

/** Bagian penerima yang sudah diproses (terkirim, gagal, atau dilewati), 0–100. */
export function progressPercent(s: CampaignStats): number {
  if (s.total === 0) return 0;
  return Math.min(100, Math.round(((s.sent + s.failed + s.skipped) / s.total) * 100));
}

/** Persentase a dari b, dibulatkan; "–" bila b nol. */
export function percentOf(a: number, b: number): string {
  return b > 0 ? `${Math.round((a / b) * 100)}%` : "–";
}

/** Isian <input type="datetime-local"> dibaca sebagai waktu WIB → ISO UTC. null bila formatnya salah. */
export function wibLocalToIso(local: string): string | null {
  const value = local.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+07:00`);
  // Tanggal yang tidak ada (mis. 31 November) bergeser saat dibaca; tolak lewat perbandingan bolak-balik.
  return Number.isNaN(date.getTime()) || isoToWibLocal(date) !== value ? null : date.toISOString();
}

/** Waktu ISO → isian datetime-local WIB, mis. "2026-12-05T09:00". */
export function isoToWibLocal(iso: string | Date): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  return d.toISOString().slice(0, 16);
}
