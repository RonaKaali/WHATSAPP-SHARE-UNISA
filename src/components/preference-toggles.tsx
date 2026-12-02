"use client";

import { ChevronLeft, Moon, Sun } from "lucide-react";
import { cn } from "cn";
import { useT } from "@/i18n/client";

/**
 * Tombol tema dan tombol ciutkan sidebar. Keadaannya disimpan di <html> (kelas "dark",
 * atribut data-sidebar) dan localStorage; ikon berganti lewat CSS sehingga tidak ada
 * perbedaan antara HTML server dan klien.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const t = useT();
  function toggle() {
    const root = document.documentElement;
    const dark = root.classList.toggle("dark");
    try {
      localStorage.setItem("unisa-tema", dark ? "gelap" : "terang");
    } catch {}
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "grid size-9 place-items-center rounded-lg border border-unisa-border bg-unisa-surface text-unisa-muted transition-colors hover:border-unisa-green/50 hover:text-unisa-accent",
        className,
      )}
    >
      <Moon size={16} aria-hidden="true" className="dark:hidden" />
      <Sun size={16} aria-hidden="true" className="hidden dark:block" />
      <span className="sr-only dark:hidden">{t("Pakai mode gelap")}</span>
      <span className="sr-only hidden dark:inline">{t("Pakai mode terang")}</span>
    </button>
  );
}

export function SidebarToggle({ className }: { className?: string }) {
  const t = useT();
  function toggle() {
    const root = document.documentElement;
    const collapsed = root.getAttribute("data-sidebar") !== "ciut";
    if (collapsed) root.setAttribute("data-sidebar", "ciut");
    else root.removeAttribute("data-sidebar");
    try {
      localStorage.setItem("unisa-sidebar", collapsed ? "ciut" : "lebar");
    } catch {}
  }
  return (
    <button type="button" onClick={toggle} className={cn("unisa-edge-toggle grid size-7 shrink-0 place-items-center rounded-lg", className)}>
      <ChevronLeft size={14} aria-hidden="true" className="transition-transform sb-ciut:rotate-180" />
      <span className="sr-only sb-ciut:hidden">{t("Ciutkan menu samping")}</span>
      <span className="sr-only hidden sb-ciut:inline">{t("Lebarkan menu samping")}</span>
    </button>
  );
}
