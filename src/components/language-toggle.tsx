"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "cn";
import { useLocale } from "@/i18n/client";
import { LOCALE_COOKIE, type Locale } from "@/i18n/translate";

const OPTIONS: { value: Locale; label: string; name: string }[] = [
  { value: "id", label: "ID", name: "Bahasa Indonesia" },
  { value: "en", label: "EN", name: "English" },
];

/** Pilihan bahasa antarmuka (Indonesia/Inggris), disimpan di cookie agar server ikut merender bahasa yang sama. */
/** Disimpan di cookie (dibaca server saat merender) dan langsung dipasang di <html lang>. */
function rememberLocale(next: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = next;
}

export function LanguageToggle({ className, tone = "surface" }: { className?: string; tone?: "surface" | "sidebar" }) {
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  function choose(next: Locale) {
    if (next === locale) return;
    rememberLocale(next);
    start(() => router.refresh());
  }
  return (
    <div
      role="group"
      aria-label={locale === "en" ? "Language" : "Bahasa"}
      aria-busy={pending}
      className={cn(
        "inline-flex h-9 items-center gap-0.5 rounded-lg border p-0.5",
        tone === "sidebar" ? "border-white/15 bg-white/5" : "border-unisa-border bg-unisa-surface",
        className,
      )}
    >
      {OPTIONS.map((o) => {
        const active = o.value === locale;
        return (
          <button
            key={o.value}
            type="button"
            lang={o.value}
            title={o.name}
            aria-pressed={active}
            onClick={() => choose(o.value)}
            className={cn(
              "h-full rounded-md px-2 text-xs font-bold transition-colors",
              active
                ? "unisa-pill-dark"
                : tone === "sidebar"
                  ? "text-unisa-nav hover:text-white"
                  : "text-unisa-muted hover:text-unisa-accent",
            )}
          >
            <span aria-hidden="true">{o.label}</span>
            <span className="sr-only">{o.name}</span>
          </button>
        );
      })}
    </div>
  );
}
