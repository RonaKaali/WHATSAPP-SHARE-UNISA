import { getCurrentUser } from "@/server/auth/current-user";
import { SidebarNav, type NavItem } from "@/components/sidebar";
import { BookUser, GraduationCap, Tag } from "lucide-react";
import { IconGrid, IconLogout, IconUsers } from "@/components/icons";
import { signOut } from "./actions";
import { Brand } from "@/components/brand";

const ROLE_LABEL = { admin: "Admin", cs: "Staf CS" } as const;

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const mainNav: NavItem[] = [
    { href: "/dashboard", label: "Ringkasan", icon: <IconGrid /> },
    { href: "/contacts", label: "Kontak", icon: <BookUser size={18} aria-hidden="true" /> },
  ];
  const adminNav: NavItem[] = [
    { href: "/knowledge", label: "Program Studi", icon: <GraduationCap size={18} aria-hidden="true" /> },
    { href: "/labels", label: "Label", icon: <Tag size={18} aria-hidden="true" /> },
    { href: "/admin/users", label: "Pengguna", icon: <IconUsers /> },
  ];

  return (
    <div className="grid min-h-screen grid-cols-[236px_minmax(0,1fr)] max-[860px]:grid-cols-[minmax(0,1fr)]">
      <aside className="sticky top-0 flex h-screen flex-col gap-5 border-r border-unisa-border bg-white px-4 pb-5 pt-7 max-[860px]:z-10 max-[860px]:h-auto max-[860px]:gap-2.5 max-[860px]:border-b max-[860px]:border-r-0 max-[860px]:px-3 max-[860px]:pb-2 max-[860px]:pt-3.5">
        <div className="px-2.5">
          <div className="max-[860px]:hidden"><Brand /></div>
          <div className="hidden max-[860px]:block"><Brand size="compact" /></div>
        </div>
        <SidebarNav label="Menu utama" items={mainNav} />
        {user.role === "admin" ? <SidebarNav label="Pengelolaan" items={adminNav} /> : null}
        <div className="mt-auto grid gap-3 border-t border-unisa-border px-2.5 pt-4 max-[860px]:hidden">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-full bg-unisa-green text-[13px] font-bold text-white" aria-hidden="true">
              {initials(user.name)}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold">{user.name}</div>
              <div className="text-xs text-unisa-muted">{ROLE_LABEL[user.role]}</div>
            </div>
          </div>
          <form action={signOut}>
            <button type="submit" className="flex w-full items-center gap-3 rounded-[10px] py-2 font-medium text-unisa-muted hover:text-unisa-text">
              <IconLogout /> Keluar
            </button>
          </form>
        </div>
      </aside>
      <main className="grid min-w-0 content-start gap-5 px-8 pb-10 pt-7 max-[860px]:px-4 max-[860px]:pt-5">{children}</main>
    </div>
  );
}
