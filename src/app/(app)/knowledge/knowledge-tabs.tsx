"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";

const TABS = [
  { key: "programs", href: "/knowledge", label: "Program Studi" },
  { key: "faq", href: "/knowledge/faq", label: "FAQ" },
  { key: "notes", href: "/knowledge/catatan", label: "Catatan" },
] as const;

/** Bagian Knowledge Base. Semua yang aktif di sini dipakai AI saat menjawab Kontak. */
export function KnowledgeTabs({ active, counts }: { active: (typeof TABS)[number]["key"]; counts?: Partial<Record<(typeof TABS)[number]["key"], number>> }) {
  const t = useT();
  return (
    <nav aria-label={t("Bagian Knowledge Base")} className="flex gap-1 border-b border-unisa-border">
      {TABS.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={active === item.key ? "page" : undefined}
          className={`-mb-px border-b-2 px-3.5 py-2.5 text-[14px] font-semibold transition-colors ${
            active === item.key ? "border-unisa-accent text-unisa-accent" : "border-transparent text-unisa-muted hover:text-unisa-text"
          }`}
        >
          {t(item.label)}
          {counts?.[item.key] !== undefined ? <span className="ml-1.5 text-xs font-medium tabular-nums text-unisa-muted">{counts[item.key]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
