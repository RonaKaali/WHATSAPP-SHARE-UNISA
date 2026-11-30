import { jakartaDate } from "./jakarta-date";

/** Jendela Layanan: 24 jam sejak pesan terakhir dari Kontak (GLOSSARY.md). Mengirim Template tidak membukanya. */
export const SERVICE_WINDOW_HOURS = 24;

export function serviceWindow(lastInboundAt: string | null, now: Date): { open: boolean; closesAt: string | null } {
  if (!lastInboundAt) return { open: false, closesAt: null };
  const closes = new Date(new Date(lastInboundAt).getTime() + SERVICE_WINDOW_HOURS * 3_600_000);
  return { open: closes.getTime() > now.getTime(), closesAt: closes.toISOString() };
}

const time = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });
const fullDate = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" });

/** Waktu di daftar Percakapan (WIB): jam bila hari ini, "Kemarin", tanggal bila tahun ini, atau tanggal lengkap. */
export function listTime(at: string, now: Date): string {
  const day = jakartaDate(at);
  const today = jakartaDate(now);
  if (day === today) return time.format(new Date(at)).replace(".", ":");
  const yesterday = jakartaDate(new Date(now.getTime() - 86_400_000));
  if (day === yesterday) return "Kemarin";
  return day.slice(0, 4) === today.slice(0, 4) ? shortDate.format(new Date(at)) : fullDate.format(new Date(at));
}

/** Jam pesan (WIB), mis. "09:05". */
export function messageTime(at: string): string {
  return time.format(new Date(at)).replace(".", ":");
}
