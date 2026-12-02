"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Notice } from "@/components/notice";
import { ConsentBadge } from "@/components/consent-badge";
import {
  CONSENT_LABEL,
  CONSENT_SOURCE_SUGGESTIONS,
  CONTACT_TYPE_LABEL,
  CONTACT_TYPES,
  type ConsentStatus,
  type ContactField,
  type ContactFormRaw,
} from "@/domain/contacts";
import type { Role } from "@/domain/users";
import type { ContactFormState } from "./actions";
import { useT } from "@/i18n/client";

type Option = { id: string; label: string; isActive: boolean };

type Props = {
  action: (state: ContactFormState, formData: FormData) => Promise<ContactFormState>;
  initial: ContactFormRaw;
  role: Role;
  /** Status Persetujuan yang tersimpan; null untuk Kontak baru. */
  storedConsent: ConsentStatus | null;
  programs: Option[];
  labels: { id: string; name: string }[];
  today: string;
  maxCohortYear: number;
  submitLabel: string;
  cancelHref: string;
};

function FieldError({ id, message }: { id: string; message?: string }) {
  const t = useT();
  if (!message) return null;
  return (
    <p id={id} className="text-[13px] text-unisa-danger">
      {t(message)}
    </p>
  );
}

/** Label dan petunjuk berupa teks sumber (Indonesia); diterjemahkan di sini. */
function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold">
        {t(label)}
      </label>
      {children}
      {hint ? <p className="text-xs text-unisa-muted">{typeof hint === "string" ? t(hint) : hint}</p> : null}
      <FieldError id={`${htmlFor}-error`} message={error} />
    </div>
  );
}

function invalid(errors: ContactFormState["errors"], field: ContactField) {
  return errors[field] ? { "aria-invalid": true as const, "aria-describedby": `${field}-error` } : {};
}

export function ContactForm({ action, initial, role, storedConsent, programs, labels, today, maxCohortYear, submitLabel, cancelHref }: Props) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, { values: initial, errors: {}, message: null, duplicateId: null });
  const [values, setValues] = useState<ContactFormRaw>(initial);
  const set = <K extends keyof ContactFormRaw>(key: K, value: ContactFormRaw[K]) => setValues((v) => ({ ...v, [key]: value }));
  const { errors } = state;

  // Aturan yang sama dengan database; database tetap penentu akhir.
  const consentLocked = storedConsent === "opted_out" && role !== "admin";
  const optionDisabled: Record<ConsentStatus, boolean> = {
    unknown: storedConsent === "opted_out",
    opted_in: role !== "admin" && storedConsent !== "opted_in",
    opted_out: false,
  };
  const status = values.consentStatus as ConsentStatus;

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      {state.message ? <Notice tone="error">{t(state.message)}</Notice> : null}

      <section className="grid gap-4 unisa-card p-5" aria-labelledby="bagian-data">
        <h2 id="bagian-data" className="text-[17px] font-extrabold">
          {t("Data Kontak")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Nomor WhatsApp")} htmlFor="phone" hint={t("Boleh ditulis 0812…, 62812…, atau +62 812…")} error={errors.phone}>
            <Input
              id="phone"
              name="phone"
              inputMode="tel"
              autoComplete="off"
              required
              value={values.phone}
              onChange={(e) => set("phone", e.target.value)}
              {...invalid(errors, "phone")}
            />
          </Field>
          <Field label={t("Nama")} htmlFor="name" error={errors.name}>
            <Input id="name" name="name" maxLength={120} autoComplete="off" value={values.name} onChange={(e) => set("name", e.target.value)} {...invalid(errors, "name")} />
          </Field>
        </div>
        {state.duplicateId ? (
          <p className="text-[13px]">
            <Link href={`/contacts/${state.duplicateId}`} className="font-semibold text-unisa-accent underline underline-offset-2">
              {t("Buka Kontak yang memakai nomor ini")}</Link>
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("Jenis")} htmlFor="contactType" error={errors.contactType}>
            <NativeSelect id="contactType" name="contactType" value={values.contactType} onChange={(e) => set("contactType", e.target.value)} {...invalid(errors, "contactType")}>
              {CONTACT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(CONTACT_TYPE_LABEL[type])}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t("Program Studi")} htmlFor="studyProgramId" error={errors.studyProgramId}>
            <NativeSelect
              id="studyProgramId"
              name="studyProgramId"
              value={values.studyProgramId}
              onChange={(e) => set("studyProgramId", e.target.value)}
              {...invalid(errors, "studyProgramId")}
            >
              <option value="">{t("Belum dipilih")}</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isActive ? p.label : `${p.label} (${t("nonaktif")})`}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t("Angkatan")} htmlFor="cohortYear" hint={t("Tahun masuk, contoh {year}.", { year: today.slice(0, 4) })} error={errors.cohortYear}>
            <Input
              id="cohortYear"
              name="cohortYear"
              type="number"
              inputMode="numeric"
              min={2000}
              max={maxCohortYear}
              step={1}
              value={values.cohortYear}
              onChange={(e) => set("cohortYear", e.target.value)}
              {...invalid(errors, "cohortYear")}
            />
          </Field>
        </div>
      </section>

      <section className="grid gap-3 unisa-card p-5" aria-labelledby="bagian-label">
        <h2 id="bagian-label" className="text-[17px] font-extrabold">
          {t("Label")}</h2>
        {labels.length === 0 ? (
          <p className="text-unisa-muted">{role === "admin" ? t("Belum ada label. Buat label di menu Label.") : t("Belum ada label. Admin bisa membuatnya di menu Label.")}</p>
        ) : (
          <fieldset className="flex flex-wrap gap-2" aria-describedby={errors.labelIds ? "labelIds-error" : undefined}>
            <legend className="sr-only">{t("Pilih label")}</legend>
            {labels.map((label) => {
              const checked = values.labelIds.includes(label.id);
              return (
                <label
                  key={label.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50 ${
                    checked ? "border-unisa-green bg-unisa-mint text-unisa-accent" : "border-unisa-border bg-unisa-surface"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="labelIds"
                    value={label.id}
                    checked={checked}
                    onChange={(e) => set("labelIds", e.target.checked ? [...values.labelIds, label.id] : values.labelIds.filter((id) => id !== label.id))}
                    className="size-3.5 accent-unisa-green"
                  />
                  {label.name}
                </label>
              );
            })}
          </fieldset>
        )}
        <FieldError id="labelIds-error" message={errors.labelIds} />
      </section>

      <section className="grid gap-4 unisa-card p-5" aria-labelledby="bagian-persetujuan">
        <div>
          <h2 id="bagian-persetujuan" className="text-[17px] font-extrabold">
            {t("Persetujuan")}</h2>
          <p className="text-[13px] text-unisa-muted">{t("Kampanye Promosi hanya dikirim ke Kontak yang Setuju. Kontak yang Berhenti Berlangganan tidak menerima Kampanye apa pun.")}</p>
        </div>

        {consentLocked ? (
          <div className="grid gap-2">
            <ConsentBadge status="opted_out" />
            <p className="text-[13px] text-unisa-muted">{t("Kontak ini Berhenti Berlangganan. Hanya Admin yang bisa mengubahnya, dan hanya menjadi Setuju dengan tanggal dan sumber izin.")}</p>
            <input type="hidden" name="consentStatus" value={values.consentStatus} />
            <input type="hidden" name="consentDate" value={values.consentDate} />
            <input type="hidden" name="consentSource" value={values.consentSource} />
            <FieldError id="consentStatus-error" message={errors.consentStatus} />
          </div>
        ) : (
          <>
            <Field
              label={t("Status")}
              htmlFor="consentStatus"
              error={errors.consentStatus}
              hint={
                optionDisabled.opted_in && storedConsent !== "opted_in"
                  ? "Hanya Admin yang bisa mencatat Setuju."
                  : storedConsent === "opted_out"
                    ? "Dari Berhenti Berlangganan hanya bisa diubah menjadi Setuju, dengan tanggal dan sumber izin."
                    : undefined
              }
            >
              <NativeSelect
                id="consentStatus"
                name="consentStatus"
                className="sm:max-w-80"
                value={values.consentStatus}
                onChange={(e) => {
                  const next = e.target.value;
                  // Tanggal & sumber milik status lama tidak boleh terbawa ke status baru
                  // (mis. tanggal izin lama tercatat sebagai tanggal berhenti).
                  const backToStored = next === initial.consentStatus;
                  setValues((v) => ({
                    ...v,
                    consentStatus: next,
                    consentDate: backToStored ? initial.consentDate : "",
                    consentSource: backToStored ? initial.consentSource : "",
                  }));
                }}
                {...invalid(errors, "consentStatus")}
              >
                {(["unknown", "opted_in", "opted_out"] as const).map((s) => (
                  <option key={s} value={s} disabled={optionDisabled[s] && s !== storedConsent}>
                    {t(CONSENT_LABEL[s])}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {status === "opted_in" || status === "opted_out" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={status === "opted_in" ? t("Tanggal izin diberikan") : t("Tanggal berhenti (opsional)")}
                  htmlFor="consentDate"
                  hint={status === "opted_out" ? "Kosongkan untuk memakai hari ini." : undefined}
                  error={errors.consentDate}
                >
                  <Input
                    id="consentDate"
                    name="consentDate"
                    type="date"
                    max={today}
                    required={status === "opted_in"}
                    value={values.consentDate}
                    onChange={(e) => set("consentDate", e.target.value)}
                    {...invalid(errors, "consentDate")}
                  />
                </Field>
                <Field
                  label={status === "opted_in" ? t("Sumber izin") : t("Keterangan (opsional)")}
                  htmlFor="consentSource"
                  hint={status === "opted_in" ? t("Dari mana izin diperoleh, misalnya Formulir PMB online.") : t("Misalnya: diminta lewat telepon.")}
                  error={errors.consentSource}
                >
                  <Input
                    id="consentSource"
                    name="consentSource"
                    list={status === "opted_in" ? "consent-source-suggestions" : undefined}
                    maxLength={200}
                    autoComplete="off"
                    required={status === "opted_in"}
                    value={values.consentSource}
                    onChange={(e) => set("consentSource", e.target.value)}
                    {...invalid(errors, "consentSource")}
                  />
                  <datalist id="consent-source-suggestions">
                    {CONSENT_SOURCE_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </Field>
              </div>
            ) : null}
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending} className="px-5">
          {pending ? t("Menyimpan…") : submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
          {t("Batal")}</Link>
      </div>
    </form>
  );
}
