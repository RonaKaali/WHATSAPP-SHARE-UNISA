"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode };

export function SidebarNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <div className="px-2.5 pb-1.5 text-xs text-unisa-muted max-[860px]:hidden">{label}</div>
      <ul className="grid gap-0.5 max-[860px]:auto-cols-max max-[860px]:grid-flow-col max-[860px]:overflow-x-auto">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 font-medium hover:bg-unisa-cream ${
                  active ? "bg-unisa-mint font-bold text-unisa-green-dark shadow-[inset_-3px_0_0_var(--color-unisa-green)]" : ""
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
