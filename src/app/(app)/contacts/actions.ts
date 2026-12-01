"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { systemClock } from "@/server/adapters/clock";
import { jakartaDate } from "@/domain/jakarta-date";
import { normalizeIndonesianMobile } from "@/domain/phone";
import {
  asConsentStatus,
  consentFieldsChanged,
  consentRuleError,
  contactSaveError,
  isUuid,
  parseContactForm,
  type ContactField,
  type ContactFormRaw,
  type ContactInput,
} from "@/domain/contacts";

export type ContactFormState = {
  values: ContactFormRaw;
  errors: Partial<Record<ContactField, string>>;
  message: string | null;
  /** Kontak lain yang sudah memakai nomor ini. */
  duplicateId: string | null;
};

function readForm(formData: FormData): ContactFormRaw {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    phone: text("phone"),
    contactType: text("contactType"),
    studyProgramId: text("studyProgramId"),
    cohortYear: text("cohortYear"),
    labelIds: formData.getAll("labelIds").filter((v): v is string => typeof v === "string"),
    consentStatus: text("consentStatus"),
    consentDate: text("consentDate"),
    consentSource: text("consentSource"),
  };
}

function failed(values: ContactFormRaw, patch: Partial<Omit<ContactFormState, "values">>): ContactFormState {
  return { values, errors: {}, message: null, duplicateId: null, ...patch };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function findContactIdByPhone(supabase: Supabase, phoneE164: string): Promise<string | null> {
  const { data } = await supabase.schema("kontak").from("contacts").select("id").eq("phone_e164", phoneE164).maybeSingle();
  return data?.id ?? null;
}

async function saveError(supabase: Supabase, values: ContactFormRaw, input: ContactInput, error: { code?: string; message: string }, selfId: string | null) {
  const { field, message } = contactSaveError(error);
  if (field === null) return failed(values, { message });
  if (field === "phone") {
    const duplicateId = await findContactIdByPhone(supabase, input.phoneE164);
    return failed(values, { errors: { phone: message }, duplicateId: duplicateId === selfId ? null : duplicateId });
  }
  return failed(values, { errors: { [field]: message } });
}

/** Menempel/melepas label agar sama dengan pilihan di form. Mengembalikan false bila gagal. */
async function syncLabels(supabase: Supabase, contactId: string, current: string[], wanted: string[]): Promise<boolean> {
  const toRemove = current.filter((id) => !wanted.includes(id));
  const toAdd = wanted.filter((id) => !current.includes(id));
  if (toRemove.length > 0) {
    const { error } = await supabase.schema("kontak").from("contact_labels").delete().eq("contact_id", contactId).in("label_id", toRemove);
    if (error) return false;
  }
  if (toAdd.length > 0) {
    const { error } = await supabase.schema("kontak").from("contact_labels").insert(toAdd.map((labelId) => ({ contact_id: contactId, label_id: labelId })));
    if (error) return false;
  }
  return true;
}

function baseColumns(input: ContactInput) {
  return {
    name: input.name,
    phone_e164: input.phoneE164,
    contact_type: input.contactType,
    study_program_id: input.studyProgramId,
    cohort_year: input.cohortYear,
  };
}

export async function createContact(_prev: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const user = await getCurrentUser();
  const values = readForm(formData);
  const parsed = parseContactForm(values, { today: jakartaDate(systemClock.now()) });
  if (!parsed.ok) return failed(values, { errors: parsed.errors });
  const input = parsed.value;

  const rule = consentRuleError({ role: user.role, previous: null, next: input.consentStatus });
  if (rule) return failed(values, { errors: { consentStatus: rule } });

  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("kontak").from("contacts")
    .insert({ ...baseColumns(input), consent_status: input.consentStatus, consent_at: input.consentAt, consent_source: input.consentSource })
    .select("id")
    .single();
  if (error) return saveError(supabase, values, input, error, null);

  const labelsSaved = await syncLabels(supabase, data.id, [], input.labelIds);
  revalidatePath("/contacts");
  redirect(`/contacts/${data.id}?disimpan=${labelsSaved ? "baru" : "label-gagal"}`);
}

export async function updateContact(contactId: string, _prev: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const user = await getCurrentUser();
  const values = readForm(formData);
  if (!isUuid(contactId)) return failed(values, { message: "Kontak tidak ditemukan." });

  const supabase = await createClient();
  const { data: stored, error: loadError } = await supabase
    .schema("kontak").from("contacts")
    .select("consent_status, consent_at, consent_source, contact_labels(label_id)")
    .eq("id", contactId)
    .maybeSingle();
  if (loadError) return failed(values, { message: "Kontak gagal dimuat. Coba lagi." });
  if (!stored) return failed(values, { message: "Kontak tidak ditemukan. Mungkin sudah dihapus." });

  const parsed = parseContactForm(values, { today: jakartaDate(systemClock.now()) });
  if (!parsed.ok) return failed(values, { errors: parsed.errors });
  const input = parsed.value;

  const storedConsent = {
    consentStatus: asConsentStatus(stored.consent_status),
    consentAt: stored.consent_at,
    consentSource: stored.consent_source,
  };
  const rule = consentRuleError({ role: user.role, previous: storedConsent.consentStatus, next: input.consentStatus });
  if (rule) return failed(values, { errors: { consentStatus: rule } });

  // Kolom Persetujuan hanya dikirim bila berubah, agar menyimpan ulang tidak membuat riwayat palsu.
  const consentColumns = consentFieldsChanged(storedConsent, input)
    ? {
        consent_status: input.consentStatus,
        consent_at:
          input.consentAt ??
          (input.consentStatus === "opted_out" && storedConsent.consentStatus === "opted_out" ? storedConsent.consentAt : null),
        consent_source: input.consentSource,
      }
    : {};

  const { data: updated, error } = await supabase
    .schema("kontak").from("contacts")
    .update({ ...baseColumns(input), ...consentColumns })
    .eq("id", contactId)
    .select("id");
  if (error) return saveError(supabase, values, input, error, contactId);
  if (updated.length === 0) return failed(values, { message: "Kontak tidak ditemukan. Mungkin sudah dihapus." });

  const labelsSaved = await syncLabels(supabase, contactId, stored.contact_labels.map((l) => l.label_id), input.labelIds);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${contactId}`);
  redirect(`/contacts/${contactId}?disimpan=${labelsSaved ? "ubah" : "label-gagal"}`);
}

export type DeleteContactResult = { ok: false; error: string };

/**
 * Hapus permanen Kontak beserta Percakapan, pesan, dan data terkait (permintaan pemilik data).
 * Nomor diketik ulang sebagai konfirmasi; dicek lagi di database.
 */
export async function deleteContactPermanently(contactId: string, confirmPhone: string): Promise<DeleteContactResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, error: "Hanya Admin yang bisa menghapus Kontak." };
  if (!isUuid(contactId)) return { ok: false, error: "Kontak tidak ditemukan." };
  const phone = normalizeIndonesianMobile(confirmPhone);
  if (!phone.ok) return { ok: false, error: "Nomor yang diketik tidak sama dengan nomor Kontak ini." };

  const supabase = await createClient();
  const { error } = await supabase.schema("kontak").rpc("delete_contact_permanently", { p_contact_id: contactId, p_confirm_phone: phone.e164 });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "Nomor yang diketik tidak sama dengan nomor Kontak ini." };
    if (error.code === "P0002") return { ok: false, error: "Kontak sudah tidak ada. Mungkin sudah dihapus pengguna lain." };
    if (error.code === "42501") return { ok: false, error: "Hanya Admin yang bisa menghapus Kontak." };
    return { ok: false, error: "Kontak gagal dihapus. Tidak ada data yang terhapus. Coba lagi." };
  }
  revalidatePath("/contacts");
  revalidatePath("/inbox", "layout");
  revalidatePath("/dashboard");
  redirect("/contacts?dihapus=1");
}
