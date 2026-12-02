import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, makeT, parseLocale, type Locale, type TFunction } from "./translate";
import { formatDate, formatNumber, type DateStyle } from "./format";

/** Bahasa pilihan pengguna dari cookie (bawaan: Indonesia). Dipakai di Server Component dan Server Action. */
export const getLocale = cache(async (): Promise<Locale> => parseLocale((await cookies()).get(LOCALE_COOKIE)?.value));

export async function getT(): Promise<TFunction> {
  return makeT(await getLocale());
}

/** Format tanggal (WIB) dan angka sesuai bahasa antarmuka, untuk Server Component. */
export async function getFormat() {
  const locale = await getLocale();
  return {
    locale,
    date: (value: Date | string, style: DateStyle) => formatDate(locale, value, style),
    number: (n: number) => formatNumber(locale, n),
  };
}
