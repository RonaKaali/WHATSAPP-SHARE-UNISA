import { jakartaDate } from "./jakarta-date";

/** Jendela Layanan: 24 jam sejak pesan terakhir dari Kontak (GLOSSARY.md). Mengirim Template tidak membukanya. */
export const SERVICE_WINDOW_HOURS = 24;

export function serviceWindow(lastInboundAt: string | null, now: Date): { open: boolean; closesAt: string | null } {
  if (!lastInboundAt) return { open: false, closesAt: null };
  const closes = new Date(new Date(lastInboundAt).getTime() + SERVICE_WINDOW_HOURS * 3_600_000);
  return { open: closes.getTime() > now.getTime(), closesAt: closes.toISOString() };
}

type Lang = "id" | "en";
const time = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
const shortDate = {
  id: new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" }),
  en: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" }),
};
const fullDate = {
  id: new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }),
  en: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }),
};

/** Waktu di daftar Percakapan (WIB): jam bila hari ini, "Kemarin", tanggal bila tahun ini, atau tanggal lengkap. */
export function listTime(at: string, now: Date, lang: Lang = "id"): string {
  const day = jakartaDate(at);
  const today = jakartaDate(now);
  if (day === today) return time.format(new Date(at)).replace(".", ":");
  const yesterday = jakartaDate(new Date(now.getTime() - 86_400_000));
  if (day === yesterday) return lang === "en" ? "Yesterday" : "Kemarin";
  return day.slice(0, 4) === today.slice(0, 4) ? shortDate[lang].format(new Date(at)) : fullDate[lang].format(new Date(at));
}

/** Jam pesan (WIB), mis. "09:05". */
export function messageTime(at: string): string {
  return time.format(new Date(at)).replace(".", ":");
}

/** Sisa waktu Jendela Layanan, mis. "5 jam 12 menit" atau "8 menit". */
export function windowRemainingText(closesAt: string, now: Date, lang: Lang = "id"): string {
  const minutes = Math.max(0, Math.floor((new Date(closesAt).getTime() - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const [hu, mu] = lang === "en" ? ["h", "min"] : ["jam", "menit"];
  if (h === 0) return `${Math.max(m, 1)} ${mu}`;
  return m === 0 ? `${h} ${hu}` : `${h} ${hu} ${m} ${mu}`;
}

/**
 * Saat Balasan AI Otomatis menyala, Percakapan Mode AI yang belum dibalas AI selama ini tetap muncul di
 * "Menunggu staf" (mis. job runner berhenti), agar tidak ada pesan yang terlewat.
 */
export const AI_STUCK_MINUTES = 5;

export type InboxTab = "menunggu" | "saya" | "semua";

export function parseInboxTab(value: unknown, isAdmin: boolean): InboxTab {
  if (value === "saya") return "saya";
  if (value === "semua" && isAdmin) return "semua";
  return "menunggu";
}
