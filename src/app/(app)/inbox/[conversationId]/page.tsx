import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle, ArrowLeft, Bot, Check, CheckCheck, Clock, Headset } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { getConversation, type ConversationMessage } from "@/server/inbox/queries";
import { contactCampaigns } from "@/server/campaigns/queries";
import { CAMPAIGN_KIND_LABEL } from "@/domain/campaigns";
import { systemClock } from "@/server/adapters/clock";
import { CONSENT_LABEL, CONTACT_TYPE_LABEL, formatPhone, isUuid, asConsentStatus } from "@/domain/contacts";
import { MESSAGE_TYPE_LABEL } from "@/domain/kirim-events";
import { messageTime, serviceWindow, windowRemainingText } from "@/domain/inbox";
import { MESSAGE_STATUS_LABEL, sendErrorText } from "@/domain/message-status";
import { formatJakartaDate, jakartaDate } from "@/domain/jakarta-date";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { ConversationActions } from "./conversation-actions";
import { Composer } from "./composer";
import { ResendButton } from "./resend-button";
import { ContactTypeForm } from "./contact-type-form";
import { getLocale, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Percakapan")} — UNISA WhatsApp Hub` };
}

async function StatusMark({ m }: { m: ConversationMessage }) {
  const t = await getT();
  if (m.direction !== "outbound" || !m.status) return null;
  const Icon = { pending: Clock, sent: Check, delivered: CheckCheck, read: CheckCheck, failed: AlertCircle }[m.status];
  return (
    <span className={`inline-flex items-center gap-0.5 ${m.status === "read" ? "text-unisa-lime" : ""}`} title={t(MESSAGE_STATUS_LABEL[m.status])}>
      <Icon className="size-3" aria-hidden="true" />
      <span className="sr-only">{t(MESSAGE_STATUS_LABEL[m.status])}</span>
    </span>
  );
}

export default async function ConversationPage({ params }: PageProps<"/inbox/[conversationId]">) {
  const t = await getT();
  const locale = await getLocale();
  const { conversationId } = await params;
  if (!isUuid(conversationId)) notFound();
  const user = await getCurrentUser();
  const conversation = await getConversation(conversationId);
  if (!conversation) notFound();

  const { contact, messages } = conversation;
  const now = systemClock.now();
  const win = serviceWindow(contact.lastInboundAt, now);
  const title = contact.name || formatPhone(contact.phoneE164);
  const isAdmin = user.role === "admin";
  const isMine = conversation.assignedTo?.id === user.id;
  const canHandle = isMine || isAdmin;

  const days: { day: string; items: ConversationMessage[] }[] = [];
  for (const m of messages) {
    const day = jakartaDate(m.at);
    if (days.at(-1)?.day !== day) days.push({ day, items: [] });
    days.at(-1)!.items.push(m);
  }
  const consent = asConsentStatus(contact.consentStatus);
  const campaigns = await contactCampaigns(contact.id);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_260px] max-[1280px]:grid-cols-1">
      <RealtimeRefresh table="messages" filter={`conversation_id=eq.${conversation.id}`} />
      <div className="flex min-h-0 flex-col">
        <header className="grid gap-2.5 border-b border-unisa-border px-5 py-3.5 max-[560px]:px-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/inbox" className="hidden text-unisa-accent max-[960px]:block" aria-label={t("Kembali ke daftar Percakapan")}>
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
            <div className="mr-auto grid min-w-0">
              <Link href={`/contacts/${contact.id}`} className="truncate text-[15px] font-bold hover:text-unisa-accent hover:underline">
                {title}
              </Link>
              <span className="text-[12.5px] text-unisa-muted tabular-nums">
                {formatPhone(contact.phoneE164)}, {t(CONTACT_TYPE_LABEL[contact.contactType])}
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                conversation.mode === "ai" ? "bg-unisa-mint text-unisa-accent" : "bg-unisa-gold-soft text-unisa-gold-text"
              }`}
            >
              {conversation.mode === "ai" ? <Bot className="size-3.5" aria-hidden="true" /> : <Headset className="size-3.5" aria-hidden="true" />}
              {conversation.mode === "ai" ? t("Mode AI") : t("Ditangani staf")}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${win.open ? "bg-unisa-mint text-unisa-accent" : "bg-unisa-canvas text-unisa-muted"}`}
              title={t("Jendela Layanan: 24 jam sejak pesan terakhir dari Kontak")}
            >
              {win.open ? t("Jendela Layanan terbuka, sisa {time}", { time: windowRemainingText(win.closesAt!, now, locale) }) : t("Jendela Layanan tertutup")}
            </span>
          </div>
          {conversation.handoverReason ? (
            <p className="text-[12.5px] text-unisa-gold-text">
              {t("Alasan dialihkan ke staf:")} <strong>{t(conversation.handoverReason)}</strong>
            </p>
          ) : null}
          <ConversationActions
            conversationId={conversation.id}
            mode={conversation.mode}
            status={conversation.status}
            assignedTo={conversation.assignedTo?.name ?? null}
            isMine={isMine}
            isAdmin={isAdmin}
          />
        </header>

        <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto bg-unisa-cream px-5 py-4 max-[960px]:max-h-[60vh] max-[560px]:px-3" aria-label={t("Pesan dengan {name}", { name: title })}>
          {days.map(({ day, items }) => (
            <li key={day} className="grid gap-1.5">
              <p className="my-2 justify-self-center rounded-full bg-unisa-surface px-3 py-1 text-[12px] font-semibold text-unisa-muted shadow-xs">{formatJakartaDate(`${day}T12:00:00+07:00`, locale)}</p>
              <ol className="grid gap-1.5">
                {items.map((m) => {
                  const inbound = m.direction === "inbound";
                  const failed = m.status === "failed";
                  const label = m.type === "text" ? null : m.type === "template" ? "Template" : t(MESSAGE_TYPE_LABEL[m.type] ?? m.type);
                  return (
                    <li key={m.id} className={`flex ${inbound ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[min(560px,80%)] rounded-2xl px-3.5 py-2 text-[14px] leading-snug shadow-xs ${
                          inbound ? "rounded-tl-md bg-unisa-surface text-unisa-text" : failed ? "rounded-tr-md bg-unisa-danger-solid text-white" : "rounded-tr-md bg-unisa-green-dark text-white"
                        }`}
                      >
                        {label ? <span className={`mb-0.5 block text-[12px] font-semibold ${inbound ? "text-unisa-accent" : "text-unisa-lime"}`}>[{label}]</span> : null}
                        {m.body ? <p className="break-words whitespace-pre-wrap">{m.body}</p> : null}
                        {!m.body && label ? <p className={inbound ? "text-unisa-muted" : "text-white/80"}>{t("Isi {type} belum bisa ditampilkan.", { type: label.toLowerCase() })}</p> : null}
                        <span className={`mt-0.5 flex items-center justify-end gap-1.5 text-[11px] tabular-nums ${inbound ? "text-unisa-muted" : "text-white/80"}`}>
                          {!inbound && m.sentByName ? <span>{m.sentByName}</span> : null}
                          {!inbound && m.sender === "system" ? <span>{t("Otomatis")}</span> : null}
                          {!inbound && m.sender === "campaign" ? <span>{t("Kampanye|pengirim")}</span> : null}
                          <time dateTime={m.at}>{messageTime(m.at)}</time>
                          <StatusMark m={m} />
                        </span>
                        {failed ? (
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 border-t border-white/25 pt-1 text-[12px]">
                            <span>{t(sendErrorText(m.errorCode))}</span>
                            {canHandle && m.sender === "staff" ? <ResendButton messageId={m.id} conversationId={conversation.id} /> : null}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>

        {canHandle ? (
          <Composer key={`${conversation.id}-${win.open}`} conversationId={conversation.id} windowOpen={win.open} templates={conversation.templates} />
        ) : (
          <p className="border-t border-unisa-border bg-unisa-surface px-5 py-3 text-[13px] text-unisa-muted">
            {conversation.assignedTo ? t("Percakapan ini dipegang {name}.", { name: conversation.assignedTo.name }) : t("Ambil Percakapan ini untuk membalas.")}
          </p>
        )}
      </div>

      <aside aria-label={t("Profil Kontak")} className="grid content-start gap-4 overflow-y-auto border-l border-unisa-border bg-unisa-surface px-4 py-4 text-[13px] max-[1280px]:border-t max-[1280px]:border-l-0">
        <h2 className="text-[14px] font-extrabold">{t("Profil Kontak")}</h2>
        <dl className="grid gap-2.5">
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Nama")}</dt>
            <dd className="font-semibold">{contact.name || t("Tanpa nama")}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Nomor WhatsApp")}</dt>
            <dd className="tabular-nums">{formatPhone(contact.phoneE164)}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Jenis")}</dt>
            <dd>
              {contact.contactType === "unknown" ? <ContactTypeForm contactId={contact.id} conversationId={conversation.id} /> : t(CONTACT_TYPE_LABEL[contact.contactType])}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Program Studi")}</dt>
            <dd>{contact.studyProgram ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Angkatan")}</dt>
            <dd className="tabular-nums">{contact.cohortYear ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Label")}</dt>
            <dd className="flex flex-wrap gap-1">
              {contact.labels.length === 0 ? "—" : contact.labels.map((l) => (
                <span key={l} className="rounded-full bg-unisa-canvas px-2 py-0.5 text-[12px]">
                  {l}
                </span>
              ))}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Persetujuan")}</dt>
            <dd>
              {t(CONSENT_LABEL[consent])}
              {contact.consentSource ? <span className="block text-[12px] text-unisa-muted">{contact.consentSource}</span> : null}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-unisa-muted">{t("Kampanye yang pernah diterima")}</dt>
            {campaigns.length === 0 ? (
              <dd className="text-unisa-muted">{t("Belum ada")}</dd>
            ) : (
              <dd>
                <ul className="grid gap-1.5">
                  {campaigns.map((c, i) => (
                    <li key={`${c.name}-${i}`}>
                      <span className="font-semibold">{c.name}</span>
                      <span className="block text-[12px] text-unisa-muted">
                        {t(CAMPAIGN_KIND_LABEL[c.kind])}
                        {c.sentAt ? ` · ${formatJakartaDate(c.sentAt, locale)}` : ""}
                        {c.status === "failed" ? ` · ${t("gagal terkirim")}` : c.repliedAt ? ` · ${t("dibalas")}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </dd>
            )}
          </div>
        </dl>
        <Link href={`/contacts/${contact.id}`} className="text-[13px] font-semibold text-unisa-accent hover:underline">
          {t("Buka halaman Kontak")}</Link>
      </aside>
    </div>
  );
}
