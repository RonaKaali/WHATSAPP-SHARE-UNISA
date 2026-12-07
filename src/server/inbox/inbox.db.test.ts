import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runJobs } from "@/server/jobs/runner";
import { systemClock } from "@/server/adapters/clock";
import type { SystemDb } from "@/server/system-db";
import { adminClient, anonClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";

/** Tabel & fungsi Fase 5 lewat service role (seperti webhook dan job runner) dan lewat RLS pengguna. */
const PNID = `uji-pnid-${crypto.randomUUID().slice(0, 8)}`;
const JOB_TYPE = `uji_${crypto.randomUUID().slice(0, 8)}`;
let accountId: string;
let cs: TestUser;
let csDb: SupabaseClient;
const phones: string[] = [];
const eventKeys: string[] = [];

function ingest(phone: string, wamid: string, fields: Partial<{ type: string; body: string | null; at: string; name: string | null; pnid: string }> = {}) {
  return adminClient().schema("pesan").rpc("ingest_inbound_message", {
    p_phone_number_id: fields.pnid ?? PNID,
    p_phone_e164: phone,
    p_profile_name: fields.name ?? null,
    p_wamid: wamid,
    p_type: fields.type ?? "text",
    p_body: fields.body === undefined ? "Halo" : fields.body,
    p_raw: { uji: true },
    p_provider_timestamp: fields.at ?? new Date().toISOString(),
  });
}

describe.skipIf(!hasTestDb)("Inbox: akun WhatsApp, Percakapan, pesan, webhook, dan antrian job", () => {
  beforeAll(async () => {
    const { data, error } = await adminClient().schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, display_number: "+62 22 000 000", name: "Uji" }).select("id").single();
    assert.equal(error, null);
    accountId = data!.id;
    cs = await createTestUser({ label: "cs-inbox" });
    csDb = await signedInClient(cs);
  });

  afterAll(async () => {
    const admin = adminClient();
    if (phones.length) await admin.schema("kontak").from("contacts").delete().in("phone_e164", phones);
    await admin.schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    if (eventKeys.length) await admin.schema("sistem").from("webhook_events").delete().in("event_id", eventKeys);
    await admin.schema("sistem").from("jobs").delete().like("type", "uji_%");
    await deleteTestUsers();
  });

  describe("ingest_inbound_message", () => {
    it("nomor baru → Kontak Belum Dikenal bersumber inbound, Percakapan dibuka, pesan tersimpan", async () => {
      const phone = testPhone();
      phones.push(phone);
      const at = "2026-11-30T01:00:00.000Z";
      const { data, error } = await ingest(phone, `wamid.uji.${crypto.randomUUID()}`, { name: "Siti Uji", at });
      assert.equal(error, null);
      assert.equal((data as { status: string }).status, "stored");

      const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id, name, source, contact_type, consent_status, last_inbound_at").eq("phone_e164", phone).single();
      assert.equal(contact!.source, "inbound");
      assert.equal(contact!.contact_type, "unknown");
      assert.equal(contact!.consent_status, "unknown");
      assert.equal(contact!.name, "Siti Uji");
      assert.equal(new Date(contact!.last_inbound_at!).toISOString(), at);

      const { data: conv } = await adminClient().schema("pesan").from("conversations").select("id, mode, status, last_message_at, whatsapp_account_id").eq("contact_id", contact!.id).single();
      assert.equal(conv!.whatsapp_account_id, accountId);
      assert.equal(conv!.mode, "ai");
      assert.equal(conv!.status, "open");
      const { data: msgs } = await adminClient().schema("pesan").from("messages").select("direction, sender, type, body").eq("conversation_id", conv!.id);
      assert.deepEqual(msgs, [{ direction: "inbound", sender: "contact", type: "text", body: "Halo" }]);
    });

    it("wamid yang sama hanya tersimpan sekali; Kontak lama tidak diganti namanya; waktu masuk terakhir tidak mundur", async () => {
      const phone = testPhone();
      phones.push(phone);
      const wamid = `wamid.uji.${crypto.randomUUID()}`;
      await ingest(phone, wamid, { name: "Nama Awal", at: "2026-11-30T03:00:00.000Z" });
      const dup = await ingest(phone, wamid, { at: "2026-11-30T03:00:00.000Z" });
      assert.equal((dup.data as { status: string }).status, "duplicate");
      await ingest(phone, `wamid.uji.${crypto.randomUUID()}`, { name: "Nama Lain", at: "2026-11-30T02:00:00.000Z", type: "image", body: null });

      const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id, name, last_inbound_at").eq("phone_e164", phone).single();
      assert.equal(contact!.name, "Nama Awal");
      assert.equal(new Date(contact!.last_inbound_at!).toISOString(), "2026-11-30T03:00:00.000Z");
      const { count } = await adminClient().schema("pesan").from("messages").select("id, conversations!inner(contact_id)", { count: "exact", head: true }).eq("conversations.contact_id", contact!.id);
      assert.equal(count, 2);
    });

    it("phone_number_id tidak dikenal → unknown_account, tanpa data tersimpan", async () => {
      const phone = testPhone();
      const { data } = await ingest(phone, `wamid.uji.${crypto.randomUUID()}`, { pnid: "tidak-ada" });
      assert.equal((data as { status: string }).status, "unknown_account");
      const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id").eq("phone_e164", phone);
      assert.deepEqual(contact, []);
    });
  });

  describe("record_webhook_event", () => {
    it("event yang sama disimpan dan dijadwalkan sekali", async () => {
      const key = `message.received:wamid.uji.${crypto.randomUUID()}`;
      eventKeys.push(key);
      const args = { p_event_id: key, p_event_type: "message.received", p_source: "meta", p_payload: { a: 1 } };
      const first = await adminClient().schema("sistem").rpc("record_webhook_event", args);
      const second = await adminClient().schema("sistem").rpc("record_webhook_event", args);
      assert.equal(first.error, null);
      assert.equal(first.data, true);
      assert.equal(second.data, false);
      const { data: events } = await adminClient().schema("sistem").from("webhook_events").select("id, status").eq("event_id", key);
      assert.equal(events!.length, 1);
      assert.equal(events![0]!.status, "received");
      const { data: jobs } = await adminClient().schema("sistem").from("jobs").select("type, status, payload").eq("type", "process_webhook_event").contains("payload", { webhook_event_id: events![0]!.id });
      assert.equal(jobs!.length, 1);
      await adminClient().schema("sistem").from("jobs").delete().contains("payload", { webhook_event_id: events![0]!.id });
    });
  });

  describe("claim_jobs", () => {
    it("runner yang dijeda (selama test database) tidak mengambil job apa pun", async () => {
      const { data } = await adminClient().schema("sistem").from("jobs").insert({ type: JOB_TYPE, payload: { pause: true } }).select("id").single();
      const summary = await runJobs({
        db: adminClient() as unknown as SystemDb,
        clock: systemClock,
        handlers: { [JOB_TYPE]: async () => undefined },
        types: [JOB_TYPE],
        shouldPause: async () => true,
      });
      assert.equal(summary.stoppedBy, "paused");
      assert.equal(summary.done, 0);
      const { data: job } = await adminClient().schema("sistem").from("jobs").select("status").eq("id", data!.id).single();
      assert.equal(job!.status, "pending");
      await adminClient().schema("sistem").from("jobs").delete().eq("id", data!.id);
    });

    it("dua runner bersamaan tidak pernah mengambil job yang sama", async () => {
      const rows = Array.from({ length: 12 }, (_, i) => ({ type: JOB_TYPE, payload: { i } }));
      assert.equal((await adminClient().schema("sistem").from("jobs").insert(rows)).error, null);
      const claim = () => adminClient().schema("sistem").rpc("claim_jobs", { p_limit: 5, p_lock_seconds: 60, p_types: [JOB_TYPE] });
      const results = await Promise.all([claim(), claim(), claim()]);
      const ids = results.flatMap((r) => {
        assert.equal(r.error, null);
        return (r.data as { id: number }[]).map((j) => j.id);
      });
      assert.equal(ids.length, 12);
      assert.equal(new Set(ids).size, 12, "ada job yang diambil dua kali");
      const again = await claim();
      assert.deepEqual(again.data, []);
    });

    it("job yang belum waktunya tidak diambil; job yang kuncinya kedaluwarsa diambil lagi", async () => {
      const type = `${JOB_TYPE}_b`;
      const future = new Date(Date.now() + 3_600_000).toISOString();
      const now = new Date().toISOString();
      const { error } = await adminClient()
        .schema("sistem").from("jobs")
        .insert([
          { type, status: "pending", run_at: future, locked_until: null, attempts: 0 },
          { type, status: "running", run_at: now, locked_until: new Date(Date.now() - 1000).toISOString(), attempts: 1 },
        ]);
      assert.equal(error, null);
      const { data } = await adminClient().schema("sistem").rpc("claim_jobs", { p_limit: 10, p_lock_seconds: 60, p_types: [type] });
      const claimed = data as { status: string; attempts: number }[];
      assert.equal(claimed.length, 1);
      assert.equal(claimed[0]!.attempts, 2);
      assert.equal(claimed[0]!.status, "running");
    });
  });

  describe("hak akses", () => {
    it("Staf CS membaca Percakapan & pesan, tetapi tidak antrian job, event webhook, atau menulis pesan", async () => {
      assert.ok(((await csDb.schema("pesan").from("conversations").select("id")).data ?? []).length > 0);
      assert.ok(((await csDb.schema("pesan").from("messages").select("id")).data ?? []).length > 0);
      assert.deepEqual((await csDb.schema("sistem").from("jobs").select("id").limit(1)).data ?? [], []);
      assert.deepEqual((await csDb.schema("sistem").from("webhook_events").select("id").limit(1)).data ?? [], []);
      const insert = await csDb.schema("pesan").from("messages").insert({ conversation_id: crypto.randomUUID(), direction: "outbound", sender: "staff", type: "text", body: "x" });
      assert.notEqual(insert.error, null);
      const rpc = await csDb.schema("sistem").rpc("claim_jobs", { p_limit: 1, p_lock_seconds: 60 });
      assert.notEqual(rpc.error, null);
    });

    it("pengunjung tanpa login tidak membaca apa pun", async () => {
      for (const table of ["whatsapp_accounts", "conversations", "messages"]) {
        assert.deepEqual((await anonClient().schema("pesan").from(table).select("*").limit(1)).data ?? [], [], table);
      }
    });
  });
});
