import { intlLocale, type Locale } from "./translate";

/** Format tanggal & angka per bahasa antarmuka. Semua waktu ditampilkan dalam WIB. */
const DATE_STYLES = {
  medium: { dateStyle: "medium" },
  mediumTime: { dateStyle: "medium", timeStyle: "short" },
  shortDateTime: { dateStyle: "short", timeStyle: "short" },
  dayMonth: { day: "numeric", month: "short" },
  time: { timeStyle: "short" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof DATE_STYLES;

const dateCache = new Map<string, Intl.DateTimeFormat>();
const numberCache = new Map<Locale, Intl.NumberFormat>();

export function formatDate(locale: Locale, value: Date | string, style: DateStyle): string {
  const key = `${locale}:${style}`;
  let f = dateCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Jakarta", ...DATE_STYLES[style] });
    dateCache.set(key, f);
  }
  return f.format(typeof value === "string" ? new Date(value) : value);
}

export function formatNumber(locale: Locale, n: number): string {
  let f = numberCache.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(intlLocale(locale));
    numberCache.set(locale, f);
  }
  return f.format(n);
}
