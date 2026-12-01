import Link from "next/link";

const TABS = [
  { key: "programs", href: "/knowledge", label: "Program Studi" },
  { key: "faq", href: "/knowledge/faq", label: "FAQ" },
  { key: "notes", href: "/knowledge/catatan", label: "Catatan" },
] as const;

/** Bagian Knowledge Base. Semua yang aktif di sini dipakai AI saat menjawab Kontak. */
export function KnowledgeTabs({ active, counts }: { active: (typeof TABS)[number]["key"]; counts?: Partial<Record<(typeof TABS)[number]["key"], number>> }) {
  return (
    <nav aria-label="Bagian Knowledge Base" className="flex gap-1 border-b border-unisa-border">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={`-mb-px border-b-2 px-3.5 py-2.5 text-[14px] font-semibold transition-colors ${
            active === t.key ? "border-unisa-green-dark text-unisa-green-dark" : "border-transparent text-unisa-muted hover:text-unisa-text"
          }`}
        >
          {t.label}
          {counts?.[t.key] !== undefined ? <span className="ml-1.5 text-xs font-medium tabular-nums text-unisa-muted">{counts[t.key]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
