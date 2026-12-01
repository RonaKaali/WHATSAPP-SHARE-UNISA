"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Bot, Headset, Inbox as InboxIcon } from "lucide-react";
import { formatPhone } from "@/domain/contacts";
import { MESSAGE_TYPE_LABEL } from "@/domain/kirim-events";
import { listTime, parseInboxTab, type InboxTab } from "@/domain/inbox";
import type { ConversationSummary, InboxLists } from "@/server/inbox/queries";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "#";
}

/** Pengirim pesan keluar di pratinjau daftar: balasan AI tidak boleh terlihat seperti ditulis staf. */
const OUTBOUND_PREFIX: Record<string, string> = { staff: "Staf", ai: "AI", campaign: "Kampanye", system: "Otomatis" };

function previewText(p: ConversationSummary["preview"]): string {
  if (!p) return "Belum ada pesan";
  const prefix = p.direction === "outbound" ? `${OUTBOUND_PREFIX[p.sender] ?? "Staf"}: ` : "";
  if (p.type === "text") return prefix + (p.body ?? "");
  const label = MESSAGE_TYPE_LABEL[p.type] ?? p.type;
  return `${prefix}[${label}]${p.body ? ` ${p.body}` : ""}`;
}

const EMPTY: Record<InboxTab, string> = {
  menunggu: "Tidak ada Percakapan yang menunggu. Pesan baru yang belum dibalas muncul di sini.",
  saya: "Belum ada Percakapan yang Anda pegang. Ambil dari tab Menunggu staf.",
  semua: "Belum ada pesan masuk. Pesan muncul di sini setelah nomor WhatsApp UNISA terhubung ke Kirimdev.",
};

/** Dua kolom di layar lebar (daftar + isi); di HP hanya satu yang tampil. */
export function InboxShell({ lists, now, isAdmin, children }: { lists: InboxLists; now: string; isAdmin: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = parseInboxTab(params.get("tab"), isAdmin);
  const activeId = pathname.startsWith("/inbox/") ? pathname.split("/")[2] : null;
  const nowDate = new Date(now);
  const rows = (tab === "semua" ? lists.semua : lists[tab]) ?? [];
  const tabs: { key: InboxTab; label: string; count: number }[] = [
    { key: "menunggu", label: "Menunggu staf", count: lists.menunggu.length },
    { key: "saya", label: "Milik saya", count: lists.saya.length },
    ...(isAdmin && lists.semua ? [{ key: "semua" as const, label: "Semua", count: lists.semua.length }] : []),
  ];
  const tabQuery = tab === "menunggu" ? "" : `?tab=${tab}`;

  return (
    <div className="grid h-[calc(100vh-230px)] min-h-[560px] grid-cols-[minmax(280px,340px)_minmax(0,1fr)] overflow-hidden rounded-2xl border border-unisa-border bg-white max-[960px]:h-auto max-[960px]:min-h-0 max-[960px]:grid-cols-1">
      <section aria-label="Daftar Percakapan" className={`flex min-h-0 flex-col border-r border-unisa-border max-[960px]:border-r-0 ${activeId ? "max-[960px]:hidden" : ""}`}>
        <nav aria-label="Tab Inbox" className="flex overflow-x-auto overflow-y-hidden border-b border-unisa-border px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`${pathname}${t.key === "menunggu" ? "" : `?tab=${t.key}`}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-3 text-[13px] font-semibold whitespace-nowrap ${
                tab === t.key ? "border-unisa-green text-unisa-green-dark" : "border-transparent text-unisa-muted hover:text-unisa-text"
              }`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === t.key ? "bg-unisa-mint" : "bg-unisa-canvas"}`}>{t.count}</span>
            </Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <div className="grid flex-1 place-content-center justify-items-center gap-3 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-green-dark">
              <InboxIcon className="size-5" aria-hidden="true" />
            </span>
            <p className="max-w-[34ch] text-[13px] text-unisa-muted">{EMPTY[tab]}</p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-unisa-border overflow-y-auto">
            {rows.map((c) => {
              const active = c.id === activeId;
              const title = c.contact.name || formatPhone(c.contact.phoneE164);
              const time = tab === "menunggu" && c.unansweredSince ? c.unansweredSince : c.lastMessageAt;
              return (
                <li key={c.id}>
                  <Link
                    href={`/inbox/${c.id}${tabQuery}`}
                    aria-current={active ? "page" : undefined}
                    className={`grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3 transition-colors ${active ? "bg-unisa-mint" : "hover:bg-unisa-canvas"}`}
                  >
                    <span className="row-span-3 grid size-10 place-items-center rounded-full bg-unisa-green-deep text-[13px] font-bold text-unisa-lime" aria-hidden="true">
                      {initials(c.contact.name)}
                    </span>
                    <span className="truncate text-[14px] font-semibold">{title}</span>
                    <time dateTime={time} className="text-[12px] text-unisa-muted tabular-nums" title={tab === "menunggu" ? "Menunggu sejak" : undefined}>
                      {listTime(time, nowDate)}
                    </time>
                    <span className="col-span-2 flex items-center gap-1.5 text-[13px] text-unisa-muted">
                      <span className="truncate">{previewText(c.preview)}</span>
                      <span className="ml-auto shrink-0" title={c.mode === "ai" ? "Mode AI" : "Ditangani staf"}>
                        {c.mode === "ai" ? <Bot className="size-3.5" aria-label="Mode AI" /> : <Headset className="size-3.5 text-[#8a6d14]" aria-label="Ditangani staf" />}
                      </span>
                    </span>
                    {c.handoverReason || c.status === "resolved" ? (
                      <span className="col-span-2 mt-1 flex flex-wrap gap-1">
                        {c.handoverReason ? (
                          <span className="rounded-full bg-unisa-gold-soft px-2 py-0.5 text-[11px] font-semibold text-[#8a6d14]">{c.handoverReason}</span>
                        ) : null}
                        {c.status === "resolved" ? <span className="rounded-full bg-unisa-canvas px-2 py-0.5 text-[11px] font-semibold text-unisa-muted">Selesai</span> : null}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section aria-label="Isi Percakapan" className={`flex min-h-0 flex-col ${activeId ? "" : "max-[960px]:hidden"}`}>
        {children}
      </section>
    </div>
  );
}
