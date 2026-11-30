import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { getConsentHistory, getContact, listLabels, listStudyPrograms, studyProgramLabel } from "@/server/contacts/queries";
import { systemClock } from "@/server/adapters/clock";
import { formatJakartaDate, jakartaDate } from "@/domain/jakarta-date";
import { CONSENT_LABEL, CONTACT_SOURCE_LABEL, CONTACT_TYPE_LABEL, formatPhone, isUuid, maxCohortYear } from "@/domain/contacts";
import { ConsentBadge } from "@/components/consent-badge";
import { Notice } from "@/components/notice";
import { DeleteContact } from "./delete-contact";
import { PageHeader } from "@/components/page-header";
import { ContactForm } from "../contact-form";
import { updateContact } from "../actions";

export const metadata: Metadata = { title: "Kontak — UNISA WhatsApp Hub" };

const SAVED_MESSAGE: Record<string, { tone: "success" | "error"; text: string }> = {
  baru: { tone: "success", text: "Kontak ditambahkan." },
  ubah: { tone: "success", text: "Perubahan disimpan." },
  "label-gagal": { tone: "error", text: "Kontak tersimpan, tetapi label gagal diperbarui. Periksa label lalu simpan lagi." },
};

const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

export default async function ContactPage({ params, searchParams }: PageProps<"/contacts/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await getCurrentUser();
  const [contact, history, programs, labels, query] = await Promise.all([
    getContact(id),
    getConsentHistory(id),
    listStudyPrograms(),
    listLabels(),
    searchParams,
  ]);
  if (!contact) notFound();

  const today = jakartaDate(systemClock.now());
  const saved = typeof query.disimpan === "string" ? SAVED_MESSAGE[query.disimpan] : undefined;
  // Program Studi nonaktif tetap tampil bila sedang dipakai Kontak ini.
  const programOptions = programs
    .filter((p) => p.isActive || p.id === contact.studyProgramId)
    .map((p) => ({ id: p.id, label: studyProgramLabel(p), isActive: p.isActive }));
  const source = CONTACT_SOURCE_LABEL[contact.source as keyof typeof CONTACT_SOURCE_LABEL] ?? contact.source;

  return (
    <>
      <PageHeader
        back={{ href: "/contacts", label: "Kontak" }}
        title={
          <span className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-unisa-green-deep text-[16px] font-bold text-unisa-lime" aria-hidden="true">
              {(contact.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
            </span>
            {contact.name || formatPhone(contact.phoneE164)}
          </span>
        }
        meta={<ConsentBadge status={contact.consentStatus} />}
        description={
          <span className="tabular-nums">
            {formatPhone(contact.phoneE164)}, {CONTACT_TYPE_LABEL[contact.contactType]}
          </span>
        }
      />
      {saved ? <Notice tone={saved.tone}>{saved.text}</Notice> : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <ContactForm
          // Dipasang ulang setelah tersimpan, agar form menampilkan data terbaru (mis. nomor yang sudah dinormalkan).
          key={contact.updatedAt}
          action={updateContact.bind(null, contact.id)}
          initial={{
            name: contact.name,
            phone: contact.phoneE164,
            contactType: contact.contactType,
            studyProgramId: contact.studyProgramId ?? "",
            cohortYear: contact.cohortYear ? String(contact.cohortYear) : "",
            labelIds: contact.labelIds,
            consentStatus: contact.consentStatus,
            consentDate: contact.consentAt ? jakartaDate(contact.consentAt) : "",
            consentSource: contact.consentSource ?? "",
          }}
          role={user.role}
          storedConsent={contact.consentStatus}
          programs={programOptions}
          labels={labels}
          today={today}
          maxCohortYear={maxCohortYear(today)}
          submitLabel="Simpan perubahan"
          cancelHref="/contacts"
        />

        <aside className="grid gap-5">
          <section className="grid gap-3 rounded-2xl border border-unisa-border bg-white p-6" aria-labelledby="info-kontak">
            <h2 id="info-kontak" className="text-[17px] font-bold">
              Info
            </h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-unisa-muted">Sumber</dt>
              <dd>{source}</dd>
              <dt className="text-unisa-muted">Ditambahkan</dt>
              <dd>{dateTime.format(new Date(contact.createdAt))}</dd>
              <dt className="text-unisa-muted">Diperbarui</dt>
              <dd>{dateTime.format(new Date(contact.updatedAt))}</dd>
              <dt className="text-unisa-muted">Pesan masuk terakhir</dt>
              <dd>{contact.lastInboundAt ? dateTime.format(new Date(contact.lastInboundAt)) : "Belum ada"}</dd>
            </dl>
          </section>

          <section className="grid gap-3 rounded-2xl border border-unisa-border bg-white p-6" aria-labelledby="riwayat-persetujuan">
            <h2 id="riwayat-persetujuan" className="text-[17px] font-bold">
              Riwayat Persetujuan
            </h2>
            {history.length === 0 ? (
              <p className="text-[13px] text-unisa-muted">Belum ada catatan. Riwayat muncul saat status Persetujuan diubah.</p>
            ) : (
              <ol className="grid gap-3">
                {history.map((event) => (
                  <li key={event.id} className="grid gap-1 border-l-2 border-unisa-border-mint pl-3 text-[13px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <ConsentBadge status={event.status} />
                      {event.previousStatus ? <span className="text-unisa-muted">dari {CONSENT_LABEL[event.previousStatus]}</span> : null}
                    </div>
                    {event.consentAt ? <div>Tanggal: {formatJakartaDate(event.consentAt)}</div> : null}
                    {event.source ? <div>Sumber: {event.source}</div> : null}
                    <div className="text-xs text-unisa-muted">
                      Dicatat oleh {event.recordedByName || "pengguna"}, {dateTime.format(new Date(event.createdAt))}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {user.role === "admin" ? <DeleteContact contactId={contact.id} phoneE164={contact.phoneE164} name={contact.name} /> : null}
        </aside>
      </div>
    </>
  );
}
