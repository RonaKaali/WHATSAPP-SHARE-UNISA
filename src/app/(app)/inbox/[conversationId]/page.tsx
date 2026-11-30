import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, Headset } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { getConversation } from "@/server/inbox/queries";
import { systemClock } from "@/server/adapters/clock";
import { CONTACT_TYPE_LABEL, formatPhone, isUuid } from "@/domain/contacts";
import { MESSAGE_TYPE_LABEL } from "@/domain/kirim-events";
import { messageTime, serviceWindow } from "@/domain/inbox";
import { formatJakartaDate, jakartaDate } from "@/domain/jakarta-date";

export const metadata: Metadata = { title: "Percakapan — UNISA WhatsApp Hub" };

const closeTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function ConversationPage({ params }: PageProps<"/inbox/[conversationId]">) {
  const { conversationId } = await params;
  if (!isUuid(conversationId)) notFound();
  await getCurrentUser();
  const conversation = await getConversation(conversationId);
  if (!conversation) notFound();

  const { contact, messages } = conversation;
  const serviceWin = serviceWindow(contact.lastInboundAt, systemClock.now());
  const title = contact.name || formatPhone(contact.phoneE164);

  // Kelompokkan pesan per tanggal WIB.
  const days: { day: string; items: typeof messages }[] = [];
  for (const m of messages) {
    const day = jakartaDate(m.at);
    if (days.at(-1)?.day !== day) days.push({ day, items: [] });
    days.at(-1)!.items.push(m);
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-unisa-border px-5 py-3.5 max-[560px]:px-4">
        <Link href="/inbox" className="hidden text-unisa-green-dark max-[960px]:block" aria-label="Kembali ke daftar Percakapan">
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="mr-auto grid min-w-0">
          <Link href={`/contacts/${contact.id}`} className="truncate text-[15px] font-bold hover:text-unisa-green-dark hover:underline">
            {title}
          </Link>
          <span className="text-[12.5px] text-unisa-muted tabular-nums">
            {formatPhone(contact.phoneE164)}, {CONTACT_TYPE_LABEL[contact.contactType]}
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
            conversation.mode === "ai" ? "bg-unisa-mint text-unisa-green-dark" : "bg-unisa-gold-soft text-[#8a6d14]"
          }`}
        >
          {conversation.mode === "ai" ? <Bot className="size-3.5" aria-hidden="true" /> : <Headset className="size-3.5" aria-hidden="true" />}
          {conversation.mode === "ai" ? "Mode AI" : "Ditangani Staf CS"}
        </span>
        <span className={`text-[12px] ${serviceWin.open ? "text-unisa-green-dark" : "text-unisa-muted"}`}>
          {serviceWin.open
            ? `Jendela Layanan terbuka sampai ${closeTime.format(new Date(serviceWin.closesAt!)).replace(".", ":")} WIB`
            : "Jendela Layanan tertutup: hanya Template yang bisa dikirim"}
        </span>
      </header>

      <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto bg-unisa-cream px-5 py-4 max-[960px]:max-h-[65vh] max-[560px]:px-3" aria-label={`Pesan dengan ${title}`}>
        {days.map(({ day, items }) => (
          <li key={day} className="grid gap-1.5">
            <p className="my-2 justify-self-center rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-unisa-muted shadow-xs">
              {formatJakartaDate(`${day}T12:00:00+07:00`)}
            </p>
            <ol className="grid gap-1.5">
              {items.map((m) => {
                const inbound = m.direction === "inbound";
                const label = m.type === "text" ? null : (MESSAGE_TYPE_LABEL[m.type] ?? m.type);
                return (
                  <li key={m.id} className={`flex ${inbound ? "justify-start" : "justify-end"}`}>
                    <div
                      className={`max-w-[min(560px,80%)] rounded-2xl px-3.5 py-2 text-[14px] leading-snug shadow-xs ${
                        inbound ? "rounded-tl-md bg-white text-unisa-text" : "rounded-tr-md bg-unisa-green-dark text-white"
                      }`}
                    >
                      {label ? (
                        <span className={`mb-0.5 block text-[12px] font-semibold ${inbound ? "text-unisa-green-dark" : "text-unisa-lime"}`}>[{label}]</span>
                      ) : null}
                      {m.body ? <p className="break-words whitespace-pre-wrap">{m.body}</p> : null}
                      {!m.body && label ? <p className={inbound ? "text-unisa-muted" : "text-white/80"}>Isi {label.toLowerCase()} belum bisa ditampilkan.</p> : null}
                      <time dateTime={m.at} className={`mt-0.5 block text-right text-[11px] tabular-nums ${inbound ? "text-unisa-muted" : "text-white/75"}`}>
                        {messageTime(m.at)}
                      </time>
                    </div>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>

      <footer className="border-t border-unisa-border bg-white px-5 py-3 text-[13px] text-unisa-muted max-[560px]:px-4">
        Inbox masih baca-saja. Membalas dari aplikasi sedang disiapkan.
      </footer>
    </>
  );
}
