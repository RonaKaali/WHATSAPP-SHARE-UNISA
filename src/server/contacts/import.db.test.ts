import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, rowTracker, signedInClient, testPhone, type TestUser } from "@/test/db";

/** Baris seperti yang dikirim server setelah validasi (lihat src/server/contacts/import.ts). */
type RpcRow = {
  phone_e164: string;
  name?: string | null;
  contact_type?: string | null;
  study_program_id?: string | null;
  cohort_year?: number | null;
  labels?: string[];
  consent_status?: string | null;
  consent_at?: string | null;
  consent_source?: string | null;
};

const rows = rowTracker();
let admin: TestUser;
let cs: TestUser;
let adminDb: SupabaseClient;
let csDb: SupabaseClient;
let programId: string;
let inactiveProgramId: string;
const labelPrefix = `uji-impor-${crypto.randomUUID().slice(0, 6)}`;

function importContacts(db: SupabaseClient, input: RpcRow[], updateExisting = false) {
  return db.schema("kontak").rpc("import_contacts", { p_rows: input, p_update_existing: updateExisting });
}

async function contactsByPhone(phones: string[]) {
  const { data } = await adminClient()
    .schema("kontak").from("contacts")
    .select("id, phone_e164, name, contact_type, study_program_id, cohort_year, source, consent_status, consent_source, contact_labels(labels(name))")
    .in("phone_e164", phones);
  for (const c of data ?? []) rows.track("kontak.contacts", c.id);
  return data ?? [];
}

async function createProgram(isActive: boolean) {
  const { data, error } = await adminClient()
    .schema("kontak").from("study_programs")
    .insert({ name: `uji-impor-prodi-${crypto.randomUUID().slice(0, 8)}`, level: "S1", is_active: isActive })
    .select("id")
    .single();
  assert.equal(error, null);
  return rows.track("kontak.study_programs", data!.id);
}

describe.skipIf(!hasTestDb)("Impor Kontak (import_contacts)", () => {
  beforeAll(async () => {
    admin = await createTestUser({ label: "admin-impor", role: "admin", name: "Admin Impor" });
    cs = await createTestUser({ label: "cs-impor" });
    adminDb = await signedInClient(admin);
    csDb = await signedInClient(cs);
    programId = await createProgram(true);
    inactiveProgramId = await createProgram(false);
  });

  afterAll(async () => {
    await rows.cleanup(["kontak.contacts", "kontak.study_programs"]);
    await adminClient().schema("kontak").from("labels").delete().ilike("name", `${labelPrefix}%`);
    await deleteTestUsers();
  });

  it("Staf CS tidak bisa mengimpor", async () => {
    const phone = testPhone();
    const { error } = await importContacts(csDb, [{ phone_e164: phone }]);
    assert.equal(error?.code, "42501");
    assert.equal((await contactsByPhone([phone])).length, 0);
  });

  it("Admin membuat Kontak bersumber impor, label baru dibuat, Persetujuan tercatat di riwayat", async () => {
    const [a, b] = [testPhone(), testPhone()];
    const label = `${labelPrefix}-pameran`;
    const { data, error } = await importContacts(adminDb, [
      {
        phone_e164: a,
        name: "Siti Uji",
        contact_type: "calon_mahasiswa",
        study_program_id: programId,
        cohort_year: 2027,
        labels: [label],
        consent_status: "opted_in",
        consent_at: "2026-11-02T00:00:00+07:00",
        consent_source: "Pameran pendidikan",
      },
      { phone_e164: b, labels: [label.toUpperCase()] },
    ]);
    assert.equal(error, null);
    assert.deepEqual(data, { created: 2, updated: 0, skipped: 0, labels_created: 1 });

    const saved = await contactsByPhone([a, b]);
    const siti = saved.find((c) => c.phone_e164 === a)!;
    assert.equal(siti.source, "import");
    assert.equal(siti.contact_type, "calon_mahasiswa");
    assert.equal(siti.consent_status, "opted_in");
    const other = saved.find((c) => c.phone_e164 === b)!;
    assert.equal(other.name, "");
    assert.equal(other.contact_type, "unknown");
    assert.equal(other.consent_status, "unknown");
    // Label yang sama (beda huruf besar/kecil) dipakai ulang, bukan dibuat dua kali.
    for (const c of saved) assert.equal(c.contact_labels.length, 1);

    const { data: events } = await adminClient().schema("kontak").from("consent_events").select("status, source, recorded_by, recorded_by_name").eq("contact_id", siti.id);
    assert.deepEqual(events, [{ status: "opted_in", source: "Pameran pendidikan", recorded_by: admin.id, recorded_by_name: "Admin Impor" }]);
  });

  it("nomor yang sudah ada dilewati, atau diperbarui tanpa mengosongkan data lama", async () => {
    const phone = testPhone();
    const { error: insertError } = await adminDb
      .schema("kontak").from("contacts")
      .insert({ phone_e164: phone, name: "Nama Lama", contact_type: "mahasiswa_baru", cohort_year: 2026 });
    assert.equal(insertError, null);

    const skip = await importContacts(adminDb, [{ phone_e164: phone, name: "Nama Baru" }], false);
    assert.deepEqual(skip.data, { created: 0, updated: 0, skipped: 1, labels_created: 0 });
    assert.equal((await contactsByPhone([phone]))[0]!.name, "Nama Lama");

    const label = `${labelPrefix}-update`;
    const update = await importContacts(adminDb, [{ phone_e164: phone, name: "Nama Baru", labels: [label], consent_status: "opted_out" }], true);
    assert.equal(update.error, null);
    assert.deepEqual(update.data, { created: 0, updated: 1, skipped: 0, labels_created: 1 });
    const [after] = await contactsByPhone([phone]);
    assert.equal(after!.name, "Nama Baru");
    assert.equal(after!.contact_type, "mahasiswa_baru");
    assert.equal(after!.cohort_year, 2026);
    assert.equal(after!.source, "manual", "sumber Kontak lama tidak diubah oleh impor");
    assert.equal(after!.consent_status, "opted_out");
  });

  it("atomik: satu baris gagal → tidak ada Kontak maupun label yang tersimpan", async () => {
    const [a, b] = [testPhone(), testPhone()];
    const label = `${labelPrefix}-atomik`;
    const { error } = await importContacts(adminDb, [
      { phone_e164: a, labels: [label] },
      { phone_e164: b, study_program_id: inactiveProgramId },
    ]);
    assert.equal(error?.code, "P0001");
    assert.equal((await contactsByPhone([a, b])).length, 0);
    const { data: labels } = await adminClient().schema("kontak").from("labels").select("id").eq("name", label);
    assert.deepEqual(labels, []);
  });

  it("menolak lebih dari 5000 baris", async () => {
    const many = Array.from({ length: 5001 }, () => ({ phone_e164: "+6281100000000" }));
    const { error } = await importContacts(adminDb, many);
    assert.equal(error?.code, "22023");
  });
});
