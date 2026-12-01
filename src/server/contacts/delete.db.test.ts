import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";

/** Fase 8: Admin menghapus permanen Kontak beserta semua datanya atas permintaan pemilik data. */
const PNID = `uji-pnid-hapus-${crypto.randomUUID().slice(0, 6)}`;
let accountId: string;
let admin: TestUser;
let cs: TestUser;
let adminDb: SupabaseClient;
let csDb: SupabaseClient;
const phones: string[] = [];
const eventKeys: string[] = [];
const labelName = `uji-hapus-${crypto.randomUUID().slice(0, 6)}`;

function ingest(phone: string) {
  const wamid = `wamid.uji.${crypto.randomUUID()}`;
  return adminClient().schema("pesan").rpc("ingest_inbound_message", {
    p_phone_number_id: PNID,
    p_phone_e164: phone,
    p_profile_name: "Pemilik Data",
    p_wamid: wamid,
    p_type: "text",
    p_body: "Tolong hapus data saya",
    p_raw: {},
    p_provider_timestamp: new Date().toISOString(),
  });
}

/** Event webhook yang memuat nomor (seperti payload Meta: wa_id / from). */
async function webhookEventFor(digits: string) {
  const key = `message.received:wamid.uji.${crypto.randomUUID()}`;
  eventKeys.push(key);
  await adminClient().schema("sistem").rpc("record_webhook_event", {
    p_event_id: key,
    p_event_type: "message.received",
    p_source: "meta",
    p_payload: { entry: [{ changes: [{ value: { contacts: [{ wa_id: digits }], messages: [{ from: digits }] } }] }] },
  });
  const { data } = await adminClient().schema("sistem").from("webhook_events").select("id").eq("event_id", key).single();
  return { key, id: data!.id as number };
}

/** Kontak lengkap: Percakapan + pesan, label, riwayat Persetujuan, event webhook. */
async function fullContact() {
  const phone = testPhone();
  phones.push(phone);
  await ingest(phone);
  const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id").eq("phone_e164", phone).single();
  const { error: consentError } = await adminDb
    .schema("kontak").from("contacts")
    .update({ consent_status: "opted_in", consent_at: new Date().toISOString(), consent_source: "Formulir PMB" })
    .eq("id", contact!.id);
  assert.equal(consentError, null);
  let { data: label } = await adminClient().schema("kontak").from("labels").select("id").eq("name", labelName).maybeSingle();
  if (!label) label = (await adminClient().schema("kontak").from("labels").insert({ name: labelName }).select("id").single()).data;
  await adminClient().schema("kontak").from("contact_labels").insert({ contact_id: contact!.id, label_id: label!.id });
  const event = await webhookEventFor(phone.slice(1));
  return { phone, id: contact!.id as string, event };
}

function deleteContact(db: SupabaseClient, id: string, confirmPhone: string) {
  return db.schema("kontak").rpc("delete_contact_permanently", { p_contact_id: id, p_confirm_phone: confirmPhone });
}

async function remaining(contactId: string, eventId: number) {
  const a = adminClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const convIds = ((await a.schema("pesan").from("conversations").select("id").eq("contact_id", contactId)).data ?? []).map((c) => c.id);
  return {
    contacts: await count(a.schema("kontak").from("contacts").select("id", { count: "exact", head: true }).eq("id", contactId)),
    conversations: convIds.length,
    messages: convIds.length ? await count(a.schema("pesan").from("messages").select("id", { count: "exact", head: true }).in("conversation_id", convIds)) : 0,
    contact_labels: await count(a.schema("kontak").from("contact_labels").select("contact_id", { count: "exact", head: true }).eq("contact_id", contactId)),
    consent_events: await count(a.schema("kontak").from("consent_events").select("id", { count: "exact", head: true }).eq("contact_id", contactId)),
    webhook_events: await count(a.schema("sistem").from("webhook_events").select("id", { count: "exact", head: true }).eq("id", eventId)),
    jobs: await count(a.schema("sistem").from("jobs").select("id", { count: "exact", head: true }).eq("payload->>webhook_event_id", String(eventId))),
  };
}

describe.skipIf(!hasTestDb)("Penghapusan Data Kontak", () => {
  beforeAll(async () => {
    const { data } = await adminClient().schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji hapus" }).select("id").single();
    accountId = data!.id;
    admin = await createTestUser({ label: "admin-hapus", role: "admin", name: "Admin Hapus" });
    cs = await createTestUser({ label: "cs-hapus" });
    adminDb = await signedInClient(admin);
    csDb = await signedInClient(cs);
  });

  afterAll(async () => {
    const a = adminClient();
    if (phones.length) await a.schema("kontak").from("contacts").delete().in("phone_e164", phones);
    await a.schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    const { data: events } = await a.schema("sistem").from("webhook_events").select("id").in("event_id", eventKeys);
    const ids = (events ?? []).map((e) => e.id);
    if (ids.length) {
      await a.schema("sistem").from("jobs").delete().in("payload->>webhook_event_id", ids.map(String));
      await a.schema("sistem").from("webhook_events").delete().in("id", ids);
    }
    await a.schema("kontak").from("labels").delete().eq("name", labelName);
    await a.schema("sistem").from("audit_log").delete().eq("actor_id", admin.id);
    await deleteTestUsers();
  });

  it("Admin menghapus Kontak beserta Percakapan, pesan, label, riwayat Persetujuan, dan event webhook berisi nomornya", async () => {
    const c = await fullContact();
    const before = await remaining(c.id, c.event.id);
    assert.deepEqual(before, { contacts: 1, conversations: 1, messages: 1, contact_labels: 1, consent_events: 1, webhook_events: 1, jobs: 1 });

    const { error } = await deleteContact(adminDb, c.id, c.phone);
    assert.equal(error, null);
    assert.deepEqual(await remaining(c.id, c.event.id), { contacts: 0, conversations: 0, messages: 0, contact_labels: 0, consent_events: 0, webhook_events: 0, jobs: 0 });
    // Label tetap ada untuk Kontak lain.
    assert.equal((await adminClient().schema("kontak").from("labels").select("id").eq("name", labelName)).data!.length, 1);
  });

  it("event webhook nomor lain tidak ikut terhapus, termasuk nomor yang diawali digit yang sama", async () => {
    const c = await fullContact();
    const longer = await webhookEventFor(`${c.phone.slice(1)}9`);
    await deleteContact(adminDb, c.id, c.phone);
    const { data } = await adminClient().schema("sistem").from("webhook_events").select("id").eq("id", longer.id);
    assert.equal(data!.length, 1);
  });

  it("audit_log mencatat aktor, waktu, dan aksi tanpa nomor maupun nama", async () => {
    const c = await fullContact();
    await deleteContact(adminDb, c.id, c.phone);
    const { data: logs } = await adminClient().schema("sistem").from("audit_log").select("*").eq("action", "contact_deleted").eq("entity_id", c.id);
    assert.equal(logs!.length, 1);
    const log = logs![0]!;
    assert.equal(log.actor_id, admin.id);
    assert.equal(log.entity_type, "contact");
    assert.ok(log.created_at);
    const text = JSON.stringify(log);
    assert.ok(!text.includes(c.phone.slice(3)), "nomor tidak boleh tersimpan");
    assert.ok(!text.includes("Pemilik Data"), "nama tidak boleh tersimpan");
  });

  it("pesan masuk berikutnya dari nomor itu membuat Kontak Belum Dikenal baru", async () => {
    const c = await fullContact();
    await deleteContact(adminDb, c.id, c.phone);
    await ingest(c.phone);
    const { data: fresh } = await adminClient().schema("kontak").from("contacts").select("id, contact_type, consent_status, source").eq("phone_e164", c.phone).single();
    assert.notEqual(fresh!.id, c.id);
    assert.equal(fresh!.contact_type, "unknown");
    assert.equal(fresh!.consent_status, "unknown", "Persetujuan lama tidak kembali");
    assert.equal(fresh!.source, "inbound");
  });

  it("nomor konfirmasi salah → ditolak, tidak ada yang terhapus", async () => {
    const c = await fullContact();
    const { error } = await deleteContact(adminDb, c.id, "+6281100000000");
    assert.equal(error?.code, "22023");
    assert.equal((await remaining(c.id, c.event.id)).contacts, 1);
  });

  it("Staf CS tidak bisa menghapus, baik lewat fungsi maupun langsung ke tabel", async () => {
    const c = await fullContact();
    const { error } = await deleteContact(csDb, c.id, c.phone);
    assert.equal(error?.code, "42501");
    await csDb.schema("kontak").from("contacts").delete().eq("id", c.id);
    await adminDb.schema("kontak").from("contacts").delete().eq("id", c.id);
    assert.equal((await remaining(c.id, c.event.id)).contacts, 1, "hapus langsung ke tabel juga ditolak RLS");
  });
});
