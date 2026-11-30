/**
 * Status pesan keluar sebagai state machine per wamid. Event message.status dari Kirimdev bisa datang
 * tidak berurutan; status tidak pernah mundur (read tidak kembali ke delivered).
 */
export const MESSAGE_STATUSES = ["pending", "sent", "delivered", "read", "failed"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

const RANK: Record<Exclude<MessageStatus, "failed">, number> = { pending: 0, sent: 1, delivered: 2, read: 3 };

export function isMessageStatus(value: unknown): value is MessageStatus {
  return typeof value === "string" && (MESSAGE_STATUSES as readonly string[]).includes(value);
}

/** Status berikutnya; `current` dikembalikan bila event tidak boleh mengubahnya. */
export function nextMessageStatus(current: MessageStatus | null, incoming: MessageStatus): MessageStatus {
  if (current === null) return incoming;
  if (current === incoming) return current;
  // Sudah diterima/dibaca: tidak bisa lagi menjadi gagal.
  if (incoming === "failed") return current === "delivered" || current === "read" ? current : "failed";
  // Gagal bisa dikoreksi oleh bukti pesan sampai (delivered/read), tidak oleh sent.
  if (current === "failed") return incoming === "delivered" || incoming === "read" ? incoming : current;
  return RANK[incoming] > RANK[current] ? incoming : current;
}

export const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = {
  pending: "Mengirim",
  sent: "Terkirim",
  delivered: "Diterima",
  read: "Dibaca",
  failed: "Gagal",
};

/** Kode error pesan dari Kirimdev yang tidak boleh diulang otomatis. */
export const NON_RETRYABLE_SEND_CODES = new Set([
  "outside_24h_window",
  "marketing_opted_out",
  "marketing_blocked_by_user",
  "recipient_unavailable",
  "template_not_found",
  "template_paused",
  "template_policy_violation",
  "invalid_field_value",
  "invalid_api_key",
  "contact_blocked",
  "policy_violation",
  "unsupported_message_type",
]);

/** Penjelasan untuk Staf CS di samping pesan gagal. */
export function sendErrorText(code: string | null): string {
  switch (code) {
    case "outside_24h_window":
      return "Jendela Layanan sudah tertutup. Kirim Template.";
    case "marketing_opted_out":
    case "marketing_blocked_by_user":
      return "Kontak menolak pesan promosi.";
    case "recipient_unavailable":
    case "undeliverable":
      return "Nomor tidak bisa menerima pesan WhatsApp.";
    case "template_not_found":
    case "template_paused":
    case "template_policy_violation":
      return "Template tidak bisa dipakai. Sinkron ulang Template.";
    case "rate_limit_exceeded":
    case "app_rate_limited":
    case "account_rate_limited":
      return "Kirimdev membatasi pengiriman. Coba kirim ulang sebentar lagi.";
    case "invalid_api_key":
      return "API key Kirimdev ditolak.";
    case "not_configured":
      return "API key Kirimdev belum dipasang.";
    case "network_error":
      return "Kirimdev tidak bisa dihubungi. Coba kirim ulang.";
    default:
      return code ? `Gagal terkirim (${code}).` : "Gagal terkirim.";
  }
}
