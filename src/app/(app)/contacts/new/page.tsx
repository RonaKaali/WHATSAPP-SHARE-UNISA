import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getCurrentUser } from "@/server/auth/current-user";
import { listLabels, listStudyPrograms, studyProgramLabel } from "@/server/contacts/queries";
import { systemClock } from "@/server/adapters/clock";
import { jakartaDate } from "@/domain/jakarta-date";
import { maxCohortYear } from "@/domain/contacts";
import { ContactForm } from "../contact-form";
import { createContact } from "../actions";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Tambah Kontak")} — UNISA WhatsApp Hub` };
}

export default async function NewContactPage() {
  const t = await getT();
  const user = await getCurrentUser();
  const [programs, labels] = await Promise.all([listStudyPrograms(), listLabels()]);
  const today = jakartaDate(systemClock.now());

  return (
    <>
      <PageHeader
        back={{ href: "/contacts", label: t("Kontak") }}
        title={t("Tambah Kontak")}
        description={t("Nomor WhatsApp wajib diisi. Data lain bisa dilengkapi nanti.")}
      />
      <div className="max-w-3xl">
        <ContactForm
          action={createContact}
          initial={{
            name: "",
            phone: "",
            contactType: "calon_mahasiswa",
            studyProgramId: "",
            cohortYear: "",
            labelIds: [],
            consentStatus: "unknown",
            consentDate: "",
            consentSource: "",
          }}
          role={user.role}
          storedConsent={null}
          programs={programs.filter((p) => p.isActive).map((p) => ({ id: p.id, label: studyProgramLabel(p), isActive: true }))}
          labels={labels}
          today={today}
          maxCohortYear={maxCohortYear(today)}
          submitLabel={t("Simpan Kontak")}
          cancelHref="/contacts"
        />
      </div>
    </>
  );
}
