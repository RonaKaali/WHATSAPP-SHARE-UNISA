"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode };

/** Navigasi di sidebar hijau tua. Item aktif ditandai garis limau dan latar terang. */
export function SidebarNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <div className="px-3 pb-2 text-xs font-medium text-white/55 max-[860px]:hidden">{label}</div>
      <ul className="grid gap-1 max-[860px]:auto-cols-max max-[860px]:grid-flow-col max-[860px]:gap-1.5 max-[860px]:overflow-x-auto max-[860px]:pb-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14px] font-medium transition-colors max-[860px]:py-2 ${
                  active
                    ? "bg-white/12 text-white before:absolute before:top-2 before:bottom-2 before:-left-4 before:w-1 before:rounded-r-full before:bg-unisa-lime max-[860px]:before:hidden max-[860px]:shadow-[inset_0_-2px_0_var(--color-unisa-lime)] [&_svg]:text-unisa-lime"
                    : "text-white/75 hover:bg-white/8 hover:text-white"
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
