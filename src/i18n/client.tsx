"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { makeT, type Locale, type TFunction } from "./translate";
import { formatDate, formatNumber, type DateStyle } from "./format";

const LocaleContext = createContext<Locale>("id");

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT(): TFunction {
  const locale = useContext(LocaleContext);
  return useMemo(() => makeT(locale), [locale]);
}

/** Teks terjemahan untuk dipakai di mana saja, termasuk Server Component tanpa `await getT()`. */
export function T({ children, vars }: { children: string; vars?: Record<string, string | number> }) {
  return useT()(children, vars);
}

/** Format tanggal (WIB) dan angka sesuai bahasa antarmuka. */
export function useFormat() {
  const locale = useContext(LocaleContext);
  return useMemo(
    () => ({
      date: (value: Date | string, style: DateStyle) => formatDate(locale, value, style),
      number: (n: number) => formatNumber(locale, n),
    }),
    [locale],
  );
}
