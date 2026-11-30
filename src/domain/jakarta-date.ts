/** UNISA beroperasi di WIB (UTC+7, tanpa musim panas). Tanggal yang diisi pengguna dibaca sebagai tanggal WIB. */
const TIME_ZONE = "Asia/Jakarta";

const isoDate = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const longDate = new Intl.DateTimeFormat("id-ID", { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" });

/** Tanggal WIB berformat YYYY-MM-DD. */
export function jakartaDate(value: Date | string): string {
  return isoDate.format(typeof value === "string" ? new Date(value) : value);
}

/** Awal hari WIB untuk tanggal YYYY-MM-DD, sebagai timestamp ISO. */
export function startOfJakartaDay(date: string): string {
  return `${date}T00:00:00+07:00`;
}

/** Contoh: "1 November 2026". */
export function formatJakartaDate(value: Date | string): string {
  return longDate.format(typeof value === "string" ? new Date(value) : value);
}
