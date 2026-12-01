import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  anonClient,
  createTestUser,
  deleteTestUsers,
  hasTestDb,
  rowTracker,
  signedInClient,
  testPhone,
  type TestUser,
} from "@/test/db";

const rows = rowTracker();
const CLEANUP_ORDER = ["kontak.contacts", "kontak.labels", "kontak.study_programs"];

let admin: TestUser;
let cs: TestUser;
let adminDb: SupabaseClient;
let csDb: SupabaseClient;
let activeProgramId: string;

function unique(label: string): string {
  return `uji-${label}-${crypto.randomUUID().slice(0, 8)}`;
}

async function createProgram(fields: { name?: string; level?: string; is_active?: boolean } = {}) {
  const { data, error } = await adminClient()
    .schema("kontak").from("study_programs")
    .insert({ name: fields.name ?? unique("prodi"), level: fields.level ?? "S1", faculty: "Fakultas Uji", is_active: fields.is_active ?? true })
    .select("id")
    .single();
  assert.equal(error, null);
  return rows.track("kontak.study_programs", data!.id);
}

async function createContact(db: SupabaseClient, fields: Record<string, unknown> = {}) {
  const result = await db.schema("kontak").from("contacts").insert({ phone_e164: testPhone(), name: unique("kontak"), ...fields }).select("*").single();
  if (result.data) rows.track("kontak.contacts", result.data.id);
  return result;
}

async function consentEvents(contactId: string) {
  const { data } = await adminClient()
    .schema("kontak").from("consent_events")
    .select("status, previous_status, source, recorded_by")
    .eq("contact_id", contactId)
    .order("id");
  return data ?? [];
}

describe.skipIf(!hasTestDb)("Program Studi, Kontak, Label, dan Persetujuan", () => {
  beforeAll(async () => {
    admin = await createTestUser({ label: "admin-kontak", role: "admin" });
    cs = await createTestUser({ label: "cs-kontak" });
    adminDb = await signedInClient(admin);
    csDb = await signedInClient(cs);
    activeProgramId = await createProgram();
  });

  afterAll(async () => {
    await rows.cleanup(CLEANUP_ORDER);
    await deleteTestUsers();
  });

  describe("Program Studi", () => {
    it("pengunjung yang belum login tidak bisa membaca apa pun", async () => {
      const anon = anonClient();
      for (const table of ["study_programs", "contacts", "labels", "contact_labels", "consent_events"]) {
        const { data } = await anon.schema("kontak").from(table).select("*").limit(1);
        assert.deepEqual(data ?? [], [], `anon bisa membaca ${table}`);
      }
    });

    it("Admin bisa menambah dan mengubah Program Studi", async () => {
      const { data, error } = await adminDb.schema("kontak").from("study_programs").insert({ name: unique("prodi-admin"), level: "D3" }).select("id").single();
      assert.equal(error, null);
      rows.track("kontak.study_programs", data!.id);
      const update = await adminDb.schema("kontak").from("study_programs").update({ faculty: "Fakultas Kesehatan", is_active: false }).eq("id", data!.id).select("id");
      assert.equal(update.error, null);
      assert.equal(update.data?.length, 1);
    });

    it("Staf CS bisa membaca Program Studi tetapi tidak bisa menambah atau mengubahnya", async () => {
      const read = await csDb.schema("kontak").from("study_programs").select("id").eq("id", activeProgramId);
      assert.equal(read.data?.length, 1);
      const insert = await csDb.schema("kontak").from("study_programs").insert({ name: unique("prodi-cs"), level: "S1" });
      assert.notEqual(insert.error, null);
      const update = await csDb.schema("kontak").from("study_programs").update({ name: "diubah CS" }).eq("id", activeProgramId).select("id");
      assert.deepEqual(update.data ?? [], []);
    });

    it("nama Program Studi tidak boleh kembar pada jenjang yang sama (tanpa peka huruf besar/kecil)", async () => {
      const name = unique("prodi-kembar");
      await createProgram({ name, level: "S1" });
      const twin = await adminDb.schema("kontak").from("study_programs").insert({ name: name.toUpperCase(), level: "S1" });
      assert.equal(twin.error?.code, "23505");
      const otherLevel = await adminDb.schema("kontak").from("study_programs").insert({ name, level: "D3" }).select("id").single();
      assert.equal(otherLevel.error, null);
      rows.track("kontak.study_programs", otherLevel.data!.id);
    });

    it("jenjang di luar daftar ditolak", async () => {
      const { error } = await adminDb.schema("kontak").from("study_programs").insert({ name: unique("prodi-jenjang"), level: "SMA" });
      assert.equal(error?.code, "23514");
    });
  });

  describe("Kontak", () => {
    it("Staf CS bisa menambah, membaca, dan mengubah Kontak; sumbernya tercatat manual", async () => {
      const created = await createContact(csDb, { contact_type: "calon_mahasiswa", study_program_id: activeProgramId, cohort_year: 2027 });
      assert.equal(created.error, null);
      assert.equal(created.data.source, "manual");
      assert.equal(created.data.consent_status, "unknown");
      const update = await csDb.schema("kontak").from("contacts").update({ name: "Nama Baru" }).eq("id", created.data.id).select("name").single();
      assert.equal(update.data?.name, "Nama Baru");
    });

    it("Staf CS tidak bisa menghapus Kontak", async () => {
      const created = await createContact(adminDb);
      const del = await csDb.schema("kontak").from("contacts").delete().eq("id", created.data.id).select("id");
      assert.deepEqual(del.data ?? [], []);
      const still = await adminClient().schema("kontak").from("contacts").select("id").eq("id", created.data.id);
      assert.equal(still.data?.length, 1);
    });

    it("kolom milik sistem (sumber, pesan masuk terakhir) tidak bisa diisi lewat aplikasi", async () => {
      const created = await createContact(adminDb);
      const source = await adminDb.schema("kontak").from("contacts").update({ source: "import" }).eq("id", created.data.id);
      assert.notEqual(source.error, null);
      const inbound = await csDb.schema("kontak").from("contacts").update({ last_inbound_at: new Date().toISOString() }).eq("id", created.data.id);
      assert.notEqual(inbound.error, null);
    });

    it("nomor harus berformat E.164 seluler Indonesia", async () => {
      for (const phone of ["081234567890", "+6221123456", "+1415555010", "+62812"]) {
        const { error } = await createContact(adminDb, { phone_e164: phone });
        assert.equal(error?.code, "23514", `nomor ${phone} diterima`);
      }
    });

    it("nomor yang sama tidak bisa dipakai dua Kontak", async () => {
      const phone = testPhone();
      assert.equal((await createContact(adminDb, { phone_e164: phone })).error, null);
      const twin = await createContact(csDb, { phone_e164: phone });
      assert.equal(twin.error?.code, "23505");
    });

    it("Angkatan harus tahun 4 digit yang masuk akal", async () => {
      assert.equal((await createContact(adminDb, { cohort_year: 1999 })).error?.code, "23514");
      assert.equal((await createContact(adminDb, { cohort_year: 2101 })).error?.code, "23514");
    });

    it("Program Studi nonaktif tidak bisa dipilih untuk Kontak baru, tetapi tetap melekat di Kontak lama", async () => {
      const programId = await createProgram();
      const old = await createContact(adminDb, { study_program_id: programId });
      assert.equal(old.error, null);
      await adminClient().schema("kontak").from("study_programs").update({ is_active: false }).eq("id", programId);

      const fresh = await createContact(csDb, { study_program_id: programId });
      assert.match(fresh.error?.message ?? "", /Program Studi itu sudah nonaktif/);

      const moved = await csDb.schema("kontak").from("contacts").update({ study_program_id: programId }).eq("id", (await createContact(adminDb)).data.id);
      assert.match(moved.error?.message ?? "", /Program Studi itu sudah nonaktif/);

      const keepEditing = await csDb.schema("kontak").from("contacts").update({ name: "Masih bisa diubah" }).eq("id", old.data.id).select("study_program_id").single();
      assert.equal(keepEditing.error, null);
      assert.equal(keepEditing.data?.study_program_id, programId);
    });

    it("Kontak yang dinonaktifkan penggunanya tidak bisa dibaca lagi oleh akun itu", async () => {
      const inactive = await createTestUser({ label: "cs-nonaktif-kontak" });
      const db = await signedInClient(inactive);
      await adminClient().schema("pengguna").from("profiles").update({ is_active: false }).eq("id", inactive.id);
      const { data } = await db.schema("kontak").from("contacts").select("id").limit(1);
      assert.deepEqual(data ?? [], []);
    });
  });

  describe("Persetujuan", () => {
    it("Kontak baru dengan status Belum ada data tidak mencatat riwayat", async () => {
      const created = await createContact(csDb);
      assert.deepEqual(await consentEvents(created.data.id), []);
    });

    it("Staf CS tidak bisa mencatat Persetujuan Setuju, baik saat menambah maupun mengubah Kontak", async () => {
      const insert = await createContact(csDb, { consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "Formulir PMB" });
      assert.match(insert.error?.message ?? "", /Hanya Admin/);
      const created = await createContact(csDb);
      const update = await csDb
        .schema("kontak").from("contacts")
        .update({ consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "Formulir PMB" })
        .eq("id", created.data.id);
      assert.match(update.error?.message ?? "", /Hanya Admin/);
    });

    it("Setuju wajib punya tanggal dan sumber", async () => {
      const noDate = await createContact(adminDb, { consent_status: "opted_in", consent_source: "Formulir PMB" });
      assert.equal(noDate.error?.code, "23514");
      const noSource = await createContact(adminDb, { consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00" });
      assert.equal(noSource.error?.code, "23514");
      const blankSource = await createContact(adminDb, { consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "   " });
      assert.equal(blankSource.error?.code, "23514");
    });

    it("tanggal Persetujuan tidak boleh di masa depan", async () => {
      const future = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
      const { error } = await createContact(adminDb, { consent_status: "opted_in", consent_at: future, consent_source: "Formulir PMB" });
      assert.match(error?.message ?? "", /masa depan/);
    });

    it("Admin mencatat Setuju; riwayat menyimpan status, sumber, dan pencatatnya", async () => {
      const created = await createContact(adminDb, { consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "Formulir PMB" });
      assert.equal(created.error, null);
      assert.deepEqual(await consentEvents(created.data.id), [
        { status: "opted_in", previous_status: null, source: "Formulir PMB", recorded_by: admin.id },
      ]);
    });

    it("Staf CS bisa mencatat Berhenti Berlangganan; tanggalnya diisi otomatis bila kosong", async () => {
      const created = await createContact(adminDb, { consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "Formulir PMB" });
      const update = await csDb
        .schema("kontak").from("contacts")
        .update({ consent_status: "opted_out", consent_at: null, consent_source: "Diminta lewat telepon" })
        .eq("id", created.data.id)
        .select("consent_status, consent_at")
        .single();
      assert.equal(update.error, null);
      assert.equal(update.data?.consent_status, "opted_out");
      assert.ok(update.data?.consent_at, "tanggal Berhenti Berlangganan tidak terisi");
      const events = await consentEvents(created.data.id);
      assert.deepEqual(events.at(-1), { status: "opted_out", previous_status: "opted_in", source: "Diminta lewat telepon", recorded_by: cs.id });
    });

    it("dari Berhenti Berlangganan, Staf CS tidak bisa mengubah ke status apa pun", async () => {
      const created = await createContact(csDb, { consent_status: "opted_out" });
      assert.equal(created.error, null);
      const toUnknown = await csDb.schema("kontak").from("contacts").update({ consent_status: "unknown", consent_at: null, consent_source: null }).eq("id", created.data.id);
      assert.match(toUnknown.error?.message ?? "", /Hanya Admin/);
      const toIn = await csDb
        .schema("kontak").from("contacts")
        .update({ consent_status: "opted_in", consent_at: "2026-11-01T00:00:00+07:00", consent_source: "Formulir PMB" })
        .eq("id", created.data.id);
      assert.match(toIn.error?.message ?? "", /Hanya Admin/);
    });

    it("dari Berhenti Berlangganan, Admin hanya bisa ke Setuju dengan tanggal + sumber", async () => {
      const created = await createContact(adminDb, { consent_status: "opted_out" });
      const toUnknown = await adminDb.schema("kontak").from("contacts").update({ consent_status: "unknown", consent_at: null, consent_source: null }).eq("id", created.data.id);
      assert.match(toUnknown.error?.message ?? "", /Berhenti Berlangganan hanya bisa diubah menjadi Setuju/);
      const missing = await adminDb.schema("kontak").from("contacts").update({ consent_status: "opted_in", consent_at: null, consent_source: null }).eq("id", created.data.id);
      assert.equal(missing.error?.code, "23514");
      const ok = await adminDb
        .schema("kontak").from("contacts")
        .update({ consent_status: "opted_in", consent_at: "2026-11-20T00:00:00+07:00", consent_source: "Formulir persetujuan ulang" })
        .eq("id", created.data.id)
        .select("consent_status")
        .single();
      assert.equal(ok.error, null);
      assert.equal(ok.data?.consent_status, "opted_in");
      assert.deepEqual((await consentEvents(created.data.id)).map((e) => e.status), ["opted_out", "opted_in"]);
    });

    it("riwayat menyimpan nama pencatat, terbaca juga oleh Staf CS, dan 'Sistem' bila dicatat sistem", async () => {
      const byAdmin = await createContact(adminDb, { consent_status: "opted_out" });
      const csRead = await csDb.schema("kontak").from("consent_events").select("recorded_by_name").eq("contact_id", byAdmin.data.id).single();
      assert.equal(csRead.data?.recorded_by_name, "admin-kontak");

      const bySystem = await createContact(adminClient(), { consent_status: "opted_out" });
      const systemRead = await csDb.schema("kontak").from("consent_events").select("recorded_by, recorded_by_name").eq("contact_id", bySystem.data.id).single();
      assert.deepEqual(systemRead.data, { recorded_by: null, recorded_by_name: "Sistem" });
    });

    it("mengubah kolom lain tidak menambah riwayat Persetujuan", async () => {
      const created = await createContact(adminDb, { consent_status: "opted_out" });
      await csDb.schema("kontak").from("contacts").update({ name: "Ganti nama saja" }).eq("id", created.data.id);
      assert.equal((await consentEvents(created.data.id)).length, 1);
    });

    it("riwayat Persetujuan hanya ditulis sistem, tidak bisa diubah pengguna", async () => {
      const created = await createContact(adminDb, { consent_status: "opted_out" });
      const insert = await adminDb.schema("kontak").from("consent_events").insert({ contact_id: created.data.id, status: "opted_in", source: "palsu" });
      assert.notEqual(insert.error, null);
      const read = await csDb.schema("kontak").from("consent_events").select("status").eq("contact_id", created.data.id);
      assert.equal(read.data?.length, 1);
      const del = await adminDb.schema("kontak").from("consent_events").delete().eq("contact_id", created.data.id).select("id");
      assert.deepEqual(del.data ?? [], []);
    });
  });

  describe("Label", () => {
    it("Admin mengelola label; Staf CS hanya membaca dan menempelkannya ke Kontak", async () => {
      const name = unique("label");
      const label = await adminDb.schema("kontak").from("labels").insert({ name }).select("id").single();
      assert.equal(label.error, null);
      rows.track("kontak.labels", label.data!.id);

      assert.notEqual((await csDb.schema("kontak").from("labels").insert({ name: unique("label-cs") })).error, null);
      assert.equal((await csDb.schema("kontak").from("labels").select("id").eq("id", label.data!.id)).data?.length, 1);

      const contact = await createContact(csDb);
      assert.equal((await csDb.schema("kontak").from("contact_labels").insert({ contact_id: contact.data.id, label_id: label.data!.id })).error, null);
      const removed = await csDb.schema("kontak").from("contact_labels").delete().eq("contact_id", contact.data.id).select("label_id");
      assert.equal(removed.data?.length, 1);
    });

    it("nama label tidak boleh kembar (tanpa peka huruf besar/kecil)", async () => {
      const name = unique("label-kembar");
      const first = await adminDb.schema("kontak").from("labels").insert({ name }).select("id").single();
      rows.track("kontak.labels", first.data!.id);
      assert.equal((await adminDb.schema("kontak").from("labels").insert({ name: name.toUpperCase() })).error?.code, "23505");
    });
  });

  describe("pencarian Kontak", () => {
    let programId: string;
    let labelId: string;
    let marker: string;
    let ids: { a: string; b: string; c: string };

    beforeAll(async () => {
      programId = await createProgram();
      marker = unique("cari");
      const label = await adminDb.schema("kontak").from("labels").insert({ name: unique("label-cari") }).select("id").single();
      labelId = rows.track("kontak.labels", label.data!.id);
      const a = await createContact(adminDb, { name: `${marker} Ani`, contact_type: "calon_mahasiswa", study_program_id: programId, cohort_year: 2027 });
      const b = await createContact(adminDb, { name: `${marker} Budi`, contact_type: "mahasiswa_baru", study_program_id: programId, cohort_year: 2026, consent_status: "opted_out" });
      const c = await createContact(adminDb, { name: `${marker} Citra`, contact_type: "mahasiswa_baru", cohort_year: 2026 });
      ids = { a: a.data.id, b: b.data.id, c: c.data.id };
      await adminDb.schema("kontak").from("contact_labels").insert([{ contact_id: ids.a, label_id: labelId }, { contact_id: ids.c, label_id: labelId }]);
    });

    async function search(params: Record<string, unknown>) {
      const { data, error } = await csDb.schema("kontak").rpc("search_contacts", { p_query: marker, ...params });
      assert.equal(error, null);
      return { ids: (data ?? []).map((r: { id: string }) => r.id).sort(), total: data?.[0]?.total_count ?? 0 };
    }

    it("mencari berdasarkan nama dan menghitung total", async () => {
      const result = await search({});
      assert.deepEqual(result.ids, [ids.a, ids.b, ids.c].sort());
      assert.equal(result.total, 3);
    });

    it("menyaring berdasarkan jenis, Program Studi, Angkatan, label, dan Persetujuan", async () => {
      assert.deepEqual((await search({ p_contact_type: "mahasiswa_baru" })).ids, [ids.b, ids.c].sort());
      assert.deepEqual((await search({ p_study_program_id: programId })).ids, [ids.a, ids.b].sort());
      assert.deepEqual((await search({ p_cohort_year: 2026 })).ids, [ids.b, ids.c].sort());
      assert.deepEqual((await search({ p_label_id: labelId })).ids, [ids.a, ids.c].sort());
      assert.deepEqual((await search({ p_consent_status: "opted_out" })).ids, [ids.b]);
      assert.deepEqual((await search({ p_contact_type: "mahasiswa_baru", p_label_id: labelId })).ids, [ids.c]);
    });

    it("membagi hasil per halaman dengan total tetap", async () => {
      const page1 = await search({ p_limit: 2, p_offset: 0 });
      const page2 = await search({ p_limit: 2, p_offset: 2 });
      assert.equal(page1.ids.length, 2);
      assert.equal(page2.ids.length, 1);
      assert.equal(page1.total, 3);
      assert.equal(page2.total, 3);
    });

    it("mencari berdasarkan potongan nomor", async () => {
      const { data } = await adminClient().schema("kontak").from("contacts").select("phone_e164").eq("id", ids.b).single();
      const { data: found, error } = await csDb.schema("kontak").rpc("search_contacts", { p_query: data!.phone_e164.slice(-7) });
      assert.equal(error, null);
      assert.ok(found?.some((r: { id: string }) => r.id === ids.b));
    });

    it("potongan nomor yang diawali 0 tetap ditemukan, dan 0812… tetap dibaca sebagai nomor lokal", async () => {
      // Acak agar tidak bentrok dengan test lain yang berjalan bersamaan; selalu ada potongan berawalan 0.
      const d = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
      const mid = d(3), tail = d(5);
      const phone = `+62812${mid}0${tail}`;
      const { data: c, error } = await adminClient().schema("kontak").from("contacts").insert({ phone_e164: phone, name: "uji-kontak-nol", source: "manual" }).select("id").single();
      assert.equal(error, null);
      rows.track("kontak.contacts", c!.id);
      for (const q of [`0${tail}`, `0812${mid}0`, `0812-${mid}0-${tail}`]) {
        const { data: found } = await csDb.schema("kontak").rpc("search_contacts", { p_query: q });
        assert.ok(found?.some((r: { id: string }) => r.id === c!.id), `tidak ditemukan dengan "${q}"`);
      }
    });

    it("tanda % dan _ di kata pencarian diperlakukan sebagai huruf biasa", async () => {
      const result = await csDb.schema("kontak").rpc("search_contacts", { p_query: "%" });
      assert.equal(result.error, null);
      assert.ok(!(result.data ?? []).some((r: { id: string }) => r.id === ids.a));
    });

    it("pengunjung yang belum login tidak bisa memakai pencarian", async () => {
      const { data, error } = await anonClient().schema("kontak").rpc("search_contacts", { p_query: marker });
      assert.ok(error !== null || (data ?? []).length === 0);
    });
  });
});
