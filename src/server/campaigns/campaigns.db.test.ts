import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";
import type { AudienceSummary } from "@/domain/campaigns";

/**
 * Fase 9: Filter Audiens (AND antar kriteria, OR di dalam kriteria), aturan Persetujuan, hak akses,
 * dan kunci Kampanye setelah mulai. Database dipakai bersama, jadi setiap Kontak uji diberi label unik
 * (`all`) dan setiap filter menyertakannya, agar hitungan tidak terpengaruh data lain.
 */
describe.skipIf(!hasTestDb)("Kampanye: Filter Audiens & aturan Persetujuan", () => {
  let admin: TestUser, cs: TestUser;
  let adminDb: SupabaseClient, csDb: SupabaseClient;
  const run = crypto.randomUUID().slice(0, 6);
  const labels: Record<"all" | "l1" | "l2", string> = { all: "", l1: "", l2: "" };
  let spA: string, spB: string;
  const c: Record<string, string> = {};
  const campaignIds: string[] = [];

  async function preview(kind: "promosi" | "informasi", filter: Record<string, unknown>, client = adminDb) {
    const { data, error } = await client.schema("kampanye").rpc("campaign_audience_preview", { p_kind: kind, p_filter: filter, p_sample_limit: 5 });
    return { data: data as AudienceSummary | null, error };
  }

  beforeAll(async () => {
    admin = await createTestUser({ label: "admin-f9", role: "admin" });
    cs = await createTestUser({ label: "cs-f9" });
    [adminDb, csDb] = await Promise.all([signedInClient(admin), signedInClient(cs)]);
    const db = adminClient();

    for (const key of ["all", "l1", "l2"] as const) {
      const { data, error } = await db.schema("kontak").from("labels").insert({ name: `uji-f9-${key}-${run}` }).select("id").single();
      assert.equal(error, null);
      labels[key] = data!.id;
    }
    const { data: programs } = await db.schema("kontak").from("study_programs").select("id").order("name").limit(2);
    [spA, spB] = [programs![0]!.id, programs![1]!.id];

    const past = new Date(Date.now() - 86_400_000).toISOString();
    const rows = [
      { key: "c1", name: "Ayu", contact_type: "mahasiswa_baru", study_program_id: spA, cohort_year: 2027, consent: "opted_in", extra: ["l1"] },
      { key: "c2", name: "Budi", contact_type: "mahasiswa_baru", study_program_id: spB, cohort_year: 2027, consent: "unknown", extra: ["l2"] },
      { key: "c3", name: "Citra", contact_type: "mahasiswa_baru", study_program_id: spA, cohort_year: 2026, consent: "opted_out", extra: [] },
      { key: "c4", name: "Dimas", contact_type: "calon_mahasiswa", study_program_id: spA, cohort_year: null, consent: "opted_in", extra: ["l1"] },
      { key: "c5", name: "", contact_type: "calon_mahasiswa", study_program_id: null, cohort_year: null, consent: "unknown", extra: [] },
    ] as const;
    for (const r of rows) {
      const consent =
        r.consent === "opted_in"
          ? { consent_status: "opted_in", consent_at: past, consent_source: "Formulir PMB online" }
          : r.consent === "opted_out"
            ? { consent_status: "opted_out", consent_at: past }
            : {};
      const { data, error } = await db
        .schema("kontak").from("contacts")
        .insert({ phone_e164: testPhone(), name: r.name, contact_type: r.contact_type, study_program_id: r.study_program_id, cohort_year: r.cohort_year, source: "manual", ...consent })
        .select("id")
        .single();
      assert.equal(error, null, error?.message);
      c[r.key] = data!.id;
      const labelIds = [labels.all, ...r.extra.map((k) => labels[k])];
      await db.schema("kontak").from("contact_labels").insert(labelIds.map((label_id) => ({ contact_id: data!.id, label_id })));
    }
  });

  afterAll(async () => {
    const db = adminClient();
    if (campaignIds.length) await db.schema("kampanye").from("campaigns").delete().in("id", campaignIds);
    await db.schema("kontak").from("contacts").delete().in("id", Object.values(c));
    await db.schema("kontak").from("labels").delete().in("id", Object.values(labels));
    await deleteTestUsers();
  });

  it("AND antar kriteria: Mahasiswa Baru + Program Studi A + Angkatan 2027 → hanya Ayu", async () => {
    const { data } = await preview("informasi", {
      label_ids: [labels.all],
      contact_types: ["mahasiswa_baru"],
      study_program_ids: [spA],
      cohort_years: [2027],
    });
    assert.equal(data!.matched, 1);
    assert.deepEqual(data!.sample.map((s) => s.id), [c.c1]);
  });

  it("OR di dalam satu kriteria", async () => {
    assert.equal((await preview("informasi", { label_ids: [labels.all], study_program_ids: [spA, spB] })).data!.matched, 4);
    assert.equal((await preview("informasi", { label_ids: [labels.l1, labels.l2] })).data!.matched, 3, "Ayu, Budi, Dimas");
    assert.equal((await preview("informasi", { label_ids: [labels.all], cohort_years: [2026, 2027] })).data!.matched, 3);
  });

  it("pilihan Kontak manual", async () => {
    assert.equal((await preview("informasi", { contact_ids: [c.c2, c.c5] })).data!.matched, 2);
  });

  it("Kampanye Promosi: hanya Kontak Setuju; sisanya dikecualikan dengan alasannya", async () => {
    const { data } = await preview("promosi", { label_ids: [labels.all] });
    assert.equal(data!.matched, 5);
    assert.equal(data!.eligible, 2);
    assert.deepEqual(data!.excluded, { opted_out: 1, no_consent: 2 });
    assert.deepEqual(new Set(data!.sample.map((s) => s.id)), new Set([c.c1, c.c4]));
  });

  it("Kampanye Informasi: semua kecuali Berhenti Berlangganan", async () => {
    const { data } = await preview("informasi", { label_ids: [labels.all] });
    assert.equal(data!.eligible, 4);
    assert.deepEqual(data!.excluded, { opted_out: 1, no_consent: 0 });
    assert.ok(!data!.sample.some((s) => s.id === c.c3));
    assert.equal(data!.sample.at(-1)!.id, c.c5, "Kontak tanpa nama paling akhir di contoh");
    assert.ok(data!.sample.find((s) => s.id === c.c1)!.study_program, "Program Studi ikut di contoh untuk pratinjau");
  });

  it("Staf CS tidak bisa menyusun Kampanye", async () => {
    const { error } = await preview("informasi", { label_ids: [labels.all] }, csDb);
    assert.equal(error?.code, "42501");
    const insert = await csDb.schema("kampanye").from("campaigns").insert({ name: "Coba", kind: "promosi" });
    assert.ok(insert.error, "Staf CS tidak boleh membuat Kampanye");
  });

  it("draft tersimpan dan bisa dilanjutkan; Staf CS tidak melihatnya", async () => {
    const { data, error } = await adminDb
      .schema("kampanye").from("campaigns")
      .insert({ name: `Daftar ulang ${run}`, kind: "informasi", audience_filter: { label_ids: [labels.all] }, created_by: admin.id })
      .select("id, status")
      .single();
    assert.equal(error, null);
    campaignIds.push(data!.id);
    assert.equal(data!.status, "draft");

    const update = await adminDb.schema("kampanye").from("campaigns").update({ ai_brief: "Daftar ulang 1–5 Desember." }).eq("id", data!.id).select("ai_brief").single();
    assert.equal(update.data!.ai_brief, "Daftar ulang 1–5 Desember.");
    const { data: seen } = await csDb.schema("kampanye").from("campaigns").select("id").eq("id", data!.id);
    assert.deepEqual(seen, []);
  });

  it("Kampanye yang sudah mulai terkunci: Filter Audiens & variabel tidak bisa diubah, draft lain bisa dihapus", async () => {
    const { data } = await adminDb.schema("kampanye").from("campaigns").insert({ name: `Terkunci ${run}`, kind: "promosi" }).select("id").single();
    campaignIds.push(data!.id);
    await adminClient().schema("kampanye").from("campaigns").update({ status: "running" }).eq("id", data!.id);

    const audience = await adminDb.schema("kampanye").from("campaigns").update({ audience_filter: { contact_types: ["calon_mahasiswa"] } }).eq("id", data!.id);
    assert.equal(audience.error?.code, "P0001");
    const mapping = await adminDb.schema("kampanye").from("campaigns").update({ variable_mapping: [{ source: "fixed", value: "x", fallback: "" }] }).eq("id", data!.id);
    assert.equal(mapping.error?.code, "P0001");
    const rename = await adminDb.schema("kampanye").from("campaigns").update({ name: `Terkunci (ganti nama) ${run}` }).eq("id", data!.id);
    assert.equal(rename.error, null, "nama tetap boleh diubah");

    const del = await adminDb.schema("kampanye").from("campaigns").delete().eq("id", data!.id).select("id");
    assert.deepEqual(del.data, [], "Kampanye yang sudah mulai tidak bisa dihapus");
    const status = await adminDb.schema("kampanye").from("campaigns").update({ status: "draft" } as never).eq("id", data!.id);
    assert.ok(status.error, "status hanya diubah oleh sistem");
  });

  it("pengaturan: semua pengguna aktif membaca, hanya Admin yang mengubah", async () => {
    const { data: settings } = await csDb.schema("sistem").from("ai_settings").select("stop_keywords, daily_recipient_warning").single();
    assert.deepEqual(settings!.stop_keywords, ["STOP", "BERHENTI"]);
    const csUpdate = await csDb.schema("sistem").from("ai_settings").update({ daily_recipient_warning: 1 }).eq("id", true).select("id");
    assert.deepEqual(csUpdate.data, []);
    const adminUpdate = await adminDb
      .schema("sistem").from("ai_settings")
      .update({ daily_recipient_warning: settings!.daily_recipient_warning })
      .eq("id", true)
      .select("daily_recipient_warning")
      .single();
    assert.equal(adminUpdate.error, null);
  });
});
