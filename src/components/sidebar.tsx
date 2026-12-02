"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode };

/**
 * Navigasi di sidebar batik (gaya .tpl-nav-item): teks hijau pucat, item aktif berlatar
 * hijau transparan dengan teks limau. Saat sidebar diciutkan hanya ikon yang tampil.
 */
export function SidebarNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <div className="px-4 pb-2 text-[11.5px] font-semibold text-unisa-sage max-[860px]:hidden sb-ciut:min-[861px]:hidden">{label}</div>
      <div className="mx-2 mb-2 hidden h-px bg-white/10 sb-ciut:min-[861px]:block" aria-hidden="true" />
      <ul className="grid gap-1 max-[860px]:auto-cols-max max-[860px]:grid-flow-col max-[860px]:gap-1 max-[860px]:overflow-x-auto max-[860px]:pb-1 max-[860px]:[scrollbar-width:none]">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-4 py-2.5 text-[14px] transition-colors duration-200 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75] max-[860px]:px-3 max-[860px]:py-2 max-[860px]:whitespace-nowrap sb-ciut:min-[861px]:justify-center sb-ciut:min-[861px]:px-0 ${
                  active ? "bg-unisa-green/24 font-semibold text-unisa-lime" : "text-unisa-nav hover:bg-white/8 hover:text-white"
                }`}
              >
                {item.icon}
                <span className="sb-ciut:min-[861px]:sr-only">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
