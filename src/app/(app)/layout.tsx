import Image from "next/image";
import { Activity, BookUser, Bot, CalendarDays, FileText, GraduationCap, LayoutGrid, LogOut, Megaphone, MessagesSquare, Search, Tag, UsersRound } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { SidebarNav, type NavItem } from "@/components/sidebar";
import { SidebarToggle, ThemeToggle } from "@/components/preference-toggles";
import { systemClock } from "@/server/adapters/clock";
import { formatJakartaDate } from "@/domain/jakarta-date";
import logo from "../../../public/brand/unisa-logo.png";
import { UnisaEmblem } from "@/components/brand";
import { signOut } from "./actions";
import { getLocale, getT } from "@/i18n/server";
import { intlLocale } from "@/i18n/translate";
import { LanguageToggle } from "@/components/language-toggle";

const ROLE_LABEL = { admin: "Admin", cs: "Staf CS" } as const;

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}


/** Batang bergerak dari kartu bawah sidebar template. */
const HERO_BARS = [
  "h-[18px] bg-[linear-gradient(180deg,#008F5A_0%,#173B2E_100%)] [animation-delay:0s]",
  "h-[18px] bg-[linear-gradient(180deg,#D7E83F,#008F5A)] [animation-delay:0.2s]",
  "h-[24px] bg-[linear-gradient(180deg,#D6B342,#005F3D)] [animation-delay:0.35s]",
  "h-[21px] bg-[linear-gradient(180deg,#34D399,#008F5A)] [animation-delay:0.4s]",
  "h-[26px] bg-[linear-gradient(180deg,#D7E83F,#D6B342)] [animation-delay:0.25s]",
  "h-[17px] bg-[linear-gradient(180deg,#008F5A,#005F3D)] [animation-delay:0.5s]",
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getT();
  const locale = await getLocale();
  const user = await getCurrentUser();
  const now = systemClock.now();
  const weekday = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Jakarta", weekday: "long" });
  const roleLabel = t(ROLE_LABEL[user.role]);
  const mainNav: NavItem[] = [
    { href: "/dashboard", label: t("Dashboard"), icon: <LayoutGrid aria-hidden="true" /> },
    { href: "/inbox", label: t("Inbox"), icon: <MessagesSquare aria-hidden="true" /> },
    { href: "/contacts", label: t("Kontak"), icon: <BookUser aria-hidden="true" /> },
  ];
  const adminNav: NavItem[] = [
    { href: "/campaigns", label: t("Kampanye"), icon: <Megaphone aria-hidden="true" /> },
    { href: "/knowledge", label: t("Knowledge Base"), icon: <GraduationCap aria-hidden="true" /> },
    { href: "/settings/ai", label: t("Pengaturan AI"), icon: <Bot aria-hidden="true" /> },
    { href: "/templates", label: t("Template"), icon: <FileText aria-hidden="true" /> },
    { href: "/labels", label: t("Label"), icon: <Tag aria-hidden="true" /> },
    { href: "/admin/users", label: t("Pengguna"), icon: <UsersRound aria-hidden="true" /> },
    { href: "/settings/integrations", label: t("Integrasi"), icon: <Activity aria-hidden="true" /> },
  ];

  return (
    <div className="grid min-h-screen grid-cols-[256px_minmax(0,1fr)] transition-[grid-template-columns] duration-200 sb-ciut:grid-cols-[76px_minmax(0,1fr)] max-[860px]:grid-cols-[minmax(0,1fr)]! max-[860px]:grid-rows-[auto_1fr]">
      <div className="bg-unisa-abyss max-[860px]:contents">
      <aside className="unisa-batik sticky top-0 z-20 max-[860px]:static flex h-screen flex-col gap-5 p-4 text-white sb-ciut:min-[861px]:px-3 max-[860px]:h-auto max-[860px]:gap-2.5 max-[860px]:px-3 max-[860px]:py-3">
        <div className="flex items-center justify-between gap-2 px-2 sb-ciut:min-[861px]:flex-col sb-ciut:min-[861px]:justify-center sb-ciut:min-[861px]:gap-3 sb-ciut:min-[861px]:px-0 max-[860px]:px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <UnisaEmblem size={40} className="size-10 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]" />
            <div className="min-w-0 sb-ciut:min-[861px]:hidden">
              <div className="truncate font-heading text-[15px] font-extrabold">UNISA Bandung</div>
              <div className="truncate text-xs text-unisa-sage">WhatsApp Hub</div>
            </div>
          </div>
          <SidebarToggle className="max-[860px]:hidden" />
          <div className="hidden items-center gap-2 max-[860px]:flex">
            <LanguageToggle tone="sidebar" />
            <ThemeToggle className="border-white/15 bg-white/5 text-unisa-nav hover:text-white" />
            <form action={signOut}>
              <button type="submit" aria-label={t("Keluar")} className="grid size-9 place-items-center rounded-lg border border-white/15 bg-white/5 text-unisa-nav hover:text-white">
                <LogOut size={16} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>

        <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-1 [scrollbar-width:thin] max-[860px]:gap-2 max-[860px]:overflow-visible">
          <SidebarNav label={t("Menu utama")} items={mainNav} />
          {user.role === "admin" ? <SidebarNav label={t("Pengelolaan")} items={adminNav} /> : null}
        </div>

        <div className="grid gap-3 rounded-xl border border-unisa-green/45 bg-unisa-forest-2/80 p-3 sb-ciut:min-[861px]:hidden max-[860px]:hidden">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {HERO_BARS.map((bar) => (
              <span key={bar} className={`unisa-hero-bar ${bar}`} />
            ))}
            <span className="ml-1 text-xs font-semibold text-white">WhatsApp Hub</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="unisa-avatar grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold" aria-hidden="true">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold">{user.name}</div>
              <div className="text-xs text-unisa-sage">{roleLabel}</div>
            </div>
          </div>
          <form action={signOut}>
            <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-medium text-unisa-nav transition-colors hover:bg-white/8 hover:text-white">
              <LogOut size={15} aria-hidden="true" /> {t("Keluar")}
            </button>
          </form>
        </div>
        <form action={signOut} className="hidden sb-ciut:min-[861px]:block">
          <button type="submit" title={t("Keluar")} className="mx-auto grid size-10 place-items-center rounded-lg text-unisa-nav transition-colors hover:bg-white/8 hover:text-white">
            <LogOut size={16} aria-hidden="true" />
            <span className="sr-only">{t("Keluar")}</span>
          </button>
        </form>
      </aside>
      </div>

      <div className="unisa-page-glow flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-4 border-b border-unisa-border bg-unisa-surface px-5 max-[860px]:static max-[860px]:h-14 max-[860px]:gap-3 max-[860px]:px-4">
          <div className="flex shrink-0 items-center gap-3">
            <span className="rounded-lg dark:bg-white dark:px-2 dark:py-1">
              <Image src={logo} alt={t("UNISA — Universitas 'Aisyiyah Bandung")} height={30} className="h-[30px] w-auto max-[860px]:h-6" priority />
            </span>
            <span className="h-6 w-px bg-unisa-border max-[1180px]:hidden" aria-hidden="true" />
            <span className="font-heading text-[18px] font-extrabold whitespace-nowrap max-[1180px]:hidden">WhatsApp Hub</span>
          </div>
          <form action="/contacts" method="get" role="search" className="relative ml-auto w-full max-w-sm max-[860px]:max-w-none">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
            <label htmlFor="cari-global" className="sr-only">
              {t("Cari Kontak")}
            </label>
            <input
              id="cari-global"
              name="q"
              type="search"
              placeholder={t("Cari Kontak (nama atau nomor)")}
              maxLength={100}
              className="h-10 w-full rounded-lg border border-unisa-control bg-unisa-surface pr-4 pl-10 text-sm text-unisa-text outline-none transition-colors placeholder:text-unisa-muted focus:border-unisa-green focus:ring-3 focus:ring-unisa-green/15"
            />
          </form>
          <div className="flex shrink-0 items-center gap-2.5 max-[860px]:hidden">
            <span className="unisa-pill-dark inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap max-[1040px]:hidden">
              <CalendarDays size={13} aria-hidden="true" />
              <span className="capitalize">{weekday.format(now)},</span> {formatJakartaDate(now, locale)}
            </span>
            <LanguageToggle />
            <ThemeToggle />
            <span className="unisa-avatar grid size-8 place-items-center rounded-full text-xs font-bold" title={`${user.name} (${roleLabel})`}>
              {initials(user.name)}
            </span>
          </div>
        </header>
        <main className="grid min-w-0 content-start gap-5 p-5 pb-12 max-[860px]:p-4">{children}</main>
      </div>
    </div>
  );
}
