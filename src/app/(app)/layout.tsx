import { BookUser, Bot, CalendarDays, FileText, GraduationCap, Megaphone, MessagesSquare, Search, Tag } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { SidebarNav, type NavItem } from "@/components/sidebar";
import { IconGrid, IconLogout, IconUsers } from "@/components/icons";
import { Brand } from "@/components/brand";
import { systemClock } from "@/server/adapters/clock";
import { formatJakartaDate } from "@/domain/jakarta-date";
import { signOut } from "./actions";

const ROLE_LABEL = { admin: "Admin", cs: "Staf CS" } as const;

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

const weekday = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long" });

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const now = systemClock.now();
  const mainNav: NavItem[] = [
    { href: "/dashboard", label: "Ringkasan", icon: <IconGrid /> },
    { href: "/inbox", label: "Inbox", icon: <MessagesSquare size={18} aria-hidden="true" /> },
    { href: "/contacts", label: "Kontak", icon: <BookUser size={18} aria-hidden="true" /> },
  ];
  const adminNav: NavItem[] = [
    { href: "/campaigns", label: "Kampanye", icon: <Megaphone size={18} aria-hidden="true" /> },
    { href: "/knowledge", label: "Knowledge Base", icon: <GraduationCap size={18} aria-hidden="true" /> },
    { href: "/settings/ai", label: "Pengaturan AI", icon: <Bot size={18} aria-hidden="true" /> },
    { href: "/templates", label: "Template", icon: <FileText size={18} aria-hidden="true" /> },
    { href: "/labels", label: "Label", icon: <Tag size={18} aria-hidden="true" /> },
    { href: "/admin/users", label: "Pengguna", icon: <IconUsers /> },
  ];

  return (
    <div className="grid min-h-screen grid-cols-[248px_minmax(0,1fr)] max-[860px]:grid-cols-[minmax(0,1fr)] max-[860px]:grid-rows-[auto_1fr]">
      <div className="bg-unisa-green-deep max-[860px]:sticky max-[860px]:top-0 max-[860px]:z-20">
      <aside className="sticky top-0 flex h-screen flex-col bg-unisa-green-deep text-white max-[860px]:z-20 max-[860px]:h-auto">
        <div className="border-b border-unisa-border bg-white px-6 py-5 max-[860px]:px-4 max-[860px]:py-3">
          <div className="max-[860px]:hidden">
            <Brand />
          </div>
          <div className="hidden max-[860px]:block">
            <Brand size="compact" />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-7 px-4 pb-5 pt-6 max-[860px]:gap-3 max-[860px]:px-3 max-[860px]:pb-2.5 max-[860px]:pt-2.5">
        <SidebarNav label="Menu utama" items={mainNav} />
        {user.role === "admin" ? <SidebarNav label="Pengelolaan" items={adminNav} /> : null}
        <div className="mt-auto grid gap-3 rounded-[14px] bg-unisa-green-night/60 p-3 max-[860px]:hidden">
          <div className="flex items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-unisa-lime text-[13px] font-bold text-unisa-green-deep" aria-hidden="true">
              {initials(user.name)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold">{user.name}</div>
              <div className="text-xs text-white/60">{ROLE_LABEL[user.role]}</div>
            </div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-[13px] font-medium text-white/70 hover:bg-white/8 hover:text-white"
            >
              <IconLogout /> Keluar
            </button>
          </form>
        </div>
        </div>
      </aside>
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center gap-4 border-b border-unisa-border bg-white/70 px-8 py-3.5 backdrop-blur max-[860px]:px-4">
          <form action="/contacts" method="get" role="search" className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
            <label htmlFor="cari-global" className="sr-only">
              Cari Kontak
            </label>
            <input
              id="cari-global"
              name="q"
              type="search"
              placeholder="Cari Kontak berdasarkan nama atau nomor"
              maxLength={100}
              className="h-10 w-full rounded-full border border-unisa-border bg-unisa-canvas pr-4 pl-9 text-sm outline-none transition-colors placeholder:text-unisa-muted focus:border-unisa-green focus:bg-white"
            />
          </form>
          <div className="ml-auto flex items-center gap-2.5 rounded-xl bg-unisa-green-dark px-3.5 py-2 text-white shadow-xs whitespace-nowrap max-[860px]:hidden">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/12 text-unisa-lime" aria-hidden="true">
              <CalendarDays size={16} />
            </span>
            <p className="text-left text-[12.5px] leading-tight">
              <span className="block font-semibold text-white capitalize">{weekday.format(now)}</span>
              <span className="text-white/85">{formatJakartaDate(now)}</span>
            </p>
          </div>
          <form action={signOut} className="hidden max-[860px]:block">
            <button type="submit" aria-label="Keluar" className="grid size-10 place-items-center rounded-full border border-unisa-border bg-white text-unisa-muted">
              <IconLogout />
            </button>
          </form>
        </header>
        <main className="grid min-w-0 content-start gap-6 px-8 pb-12 pt-7 max-[860px]:px-4 max-[860px]:pt-5">{children}</main>
      </div>
    </div>
  );
}
