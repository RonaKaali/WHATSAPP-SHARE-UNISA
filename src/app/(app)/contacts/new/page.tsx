import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth/current-user";
import { listLabels, listStudyPrograms, studyProgramLabel } from "@/server/contacts/queries";
import { systemClock } from "@/server/adapters/clock";
import { jakartaDate } from "@/domain/jakarta-date";
import { maxCohortYear } from "@/domain/contacts";
import { ContactForm } from "../contact-form";
import { createContact } from "../actions";

export const metadata: Metadata = { title: "Tambah Kontak — UNISA WhatsApp Hub" };

export default async function NewContactPage() {
  const user = await getCurrentUser();
  const [programs, labels] = await Promise.all([listStudyPrograms(), listLabels()]);
  const today = jakartaDate(systemClock.now());

  return (
    <>
      <div>
        <Link href="/contacts" className="text-[13px] font-semibold text-unisa-green-dark hover:underline">
          ← Kontak
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Tambah Kontak</h1>
      </div>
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
          submitLabel="Simpan Kontak"
          cancelHref="/contacts"
        />
      </div>
    </>
  );
}
