"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Bot, Headset, Inbox as InboxIcon } from "lucide-react";
import { formatPhone } from "@/domain/contacts";
import { MESSAGE_TYPE_LABEL } from "@/domain/kirim-events";
import { listTime } from "@/domain/inbox";
import type { ConversationSummary } from "@/server/inbox/queries";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "#";
}

export function previewText(p: ConversationSummary["preview"]): string {
  if (!p) return "Belum ada pesan";
  const prefix = p.direction === "outbound" ? "Anda: " : "";
  if (p.type === "text") return prefix + (p.body ?? "");
  const label = MESSAGE_TYPE_LABEL[p.type] ?? p.type;
  return `${prefix}[${label}]${p.body ? ` ${p.body}` : ""}`;
}

/** Dua kolom di layar lebar (daftar + isi); di HP hanya satu yang tampil. */
export function InboxShell({
  conversations,
  now,
  isAdmin,
  children,
}: {
  conversations: ConversationSummary[];
  now: string;
  isAdmin: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const activeId = pathname.startsWith("/inbox/") ? pathname.split("/")[2] : null;
  const nowDate = new Date(now);

  return (
    <div className="grid h-[calc(100vh-230px)] min-h-[520px] grid-cols-[minmax(280px,360px)_minmax(0,1fr)] overflow-hidden rounded-2xl border border-unisa-border bg-white max-[960px]:h-auto max-[960px]:min-h-0 max-[960px]:grid-cols-1">
      <section aria-label="Daftar Percakapan" className={`flex min-h-0 flex-col border-r border-unisa-border max-[960px]:border-r-0 ${activeId ? "max-[960px]:hidden" : ""}`}>
        <div className="flex items-center justify-between border-b border-unisa-border px-4 py-3">
          <span className="text-[13px] font-semibold text-unisa-muted">{conversations.length} Percakapan</span>
        </div>
        {conversations.length === 0 ? (
          <div className="grid flex-1 place-content-center justify-items-center gap-3 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-green-dark">
              <InboxIcon className="size-5" aria-hidden="true" />
            </span>
            <p className="font-semibold">Belum ada pesan masuk</p>
            <p className="max-w-[34ch] text-[13px] text-unisa-muted">
              {isAdmin
                ? "Pesan akan muncul di sini setelah nomor WhatsApp UNISA terhubung ke Kirimdev."
                : "Pesan dari Kontak akan muncul di sini."}
            </p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-unisa-border overflow-y-auto">
            {conversations.map((c) => {
              const active = c.id === activeId;
              const title = c.contact.name || formatPhone(c.contact.phoneE164);
              return (
                <li key={c.id}>
                  <Link
                    href={`/inbox/${c.id}`}
                    aria-current={active ? "page" : undefined}
                    className={`grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3 transition-colors ${
                      active ? "bg-unisa-mint" : "hover:bg-unisa-canvas"
                    }`}
                  >
                    <span className="row-span-2 grid size-10 place-items-center rounded-full bg-unisa-green-deep text-[13px] font-bold text-unisa-lime" aria-hidden="true">
                      {initials(c.contact.name)}
                    </span>
                    <span className="truncate text-[14px] font-semibold">{title}</span>
                    <time dateTime={c.lastMessageAt} className="text-[12px] text-unisa-muted tabular-nums">
                      {listTime(c.lastMessageAt, nowDate)}
                    </time>
                    <span className="col-span-2 flex items-center gap-1.5 text-[13px] text-unisa-muted">
                      <span className="truncate">{previewText(c.preview)}</span>
                      <span
                        className="ml-auto shrink-0"
                        title={c.mode === "ai" ? "Mode AI" : "Ditangani Staf CS"}
                        aria-label={c.mode === "ai" ? "Mode AI" : "Ditangani Staf CS"}
                      >
                        {c.mode === "ai" ? <Bot className="size-3.5" aria-hidden="true" /> : <Headset className="size-3.5 text-[#8a6d14]" aria-hidden="true" />}
                      </span>
                    </span>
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
