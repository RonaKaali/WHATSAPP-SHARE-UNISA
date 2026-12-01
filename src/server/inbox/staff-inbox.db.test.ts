import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";
import { FakeClock, FakeKirimdev } from "@/test/fakes";
import type { SystemDb } from "@/server/system-db";
import { deliverOutboundMessage } from "./send";
import { runJobs } from "@/server/jobs/runner";
import { sendMessageJob } from "@/server/jobs/handlers";

/** Fase 7: Inbox Staf CS — ambil Percakapan, balas, Template, status pesan, dan pengembalian ke antrian. */
const PNID = `uji-pnid-inbox7-${crypto.randomUUID().slice(0, 6)}`;
let accountId: string;
let admin: TestUser, cs1: TestUser, cs2: TestUser;
let adminDb: SupabaseClient, cs1Db: SupabaseClient, cs2Db: SupabaseClient;
const phones: string[] = [];
const testStart = new Date();
const clock = new FakeClock(new Date(testStart.getTime() + 60_000));
const sys = () => adminClient() as unknown as SystemDb;

/** Percakapan baru dari pesan masuk `minutesAgo` menit lalu. */
async function conversation(opts: { minutesAgo?: number; hoursAgo?: number } = {}) {
  const phone = testPhone();
  phones.push(phone);
  const at = new Date(Date.now() - ((opts.hoursAgo ?? 0) * 60 + (opts.minutesAgo ?? 1)) * 60_000).toISOString();
  const { data, error } = await adminClient().schema("pesan").rpc("ingest_inbound_message", {
    p_phone_number_id: PNID,
    p_phone_e164: phone,
    p_profile_name: "Calon Uji",
    p_wamid: `wamid.uji.${crypto.randomUUID()}`,
    p_type: "text",
    p_body: "Halo",
    p_raw: {},
    p_provider_timestamp: at,
  });
  assert.equal(error, null);
  return { id: (data as { conversation_id: string }).conversation_id, phone };
}

async function conv(id: string) {
  const { data } = await adminClient().schema("pesan").from("conversations").select("mode, status, assigned_to, handover_reason, unanswered_since").eq("id", id).single();
  return data!;
}

const queueText = (db: SupabaseClient, conversationId: string, body: string) =>
  db.schema("pesan").rpc("queue_outbound_message", { p_conversation_id: conversationId, p_type: "text", p_body: body, p_payload: { text: body } });

describe.skipIf(!hasTestDb)("Inbox Staf CS", () => {
  beforeAll(async () => {
    const { data } = await adminClient().schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji Fase 7" }).select("id").single();
    accountId = data!.id;
    admin = await createTestUser({ label: "admin-f7", role: "admin" });
    cs1 = await createTestUser({ label: "cs1-f7", name: "Staf Satu" });
    cs2 = await createTestUser({ label: "cs2-f7", name: "Staf Dua" });
    [adminDb, cs1Db, cs2Db] = await Promise.all([signedInClient(admin), signedInClient(cs1), signedInClient(cs2)]);
  });

  afterAll(async () => {
    if (phones.length) await adminClient().schema("kontak").from("contacts").delete().in("phone_e164", phones);
    await adminClient().schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    // Runner di test ini memakai Clock yang dimulai setelah testStart.
    await adminClient().schema("sistem").from("runner_heartbeats").delete().gte("started_at", testStart.toISOString());
    await deleteTestUsers();
  });

  describe("antrian dan Ambil Percakapan", () => {
    it("pesan masuk mencatat sejak kapan belum dibalas (tidak bergeser oleh pesan berikutnya)", async () => {
      const c = await conversation({ minutesAgo: 30 });
      const first = (await conv(c.id)).unanswered_since;
      assert.ok(first);
      await adminClient().schema("pesan").rpc("ingest_inbound_message", {
        p_phone_number_id: PNID, p_phone_e164: c.phone, p_profile_name: null, p_wamid: `wamid.uji.${crypto.randomUUID()}`,
        p_type: "text", p_body: "Halo lagi", p_raw: {}, p_provider_timestamp: new Date().toISOString(),
      });
      assert.equal((await conv(c.id)).unanswered_since, first);
    });

    it("Admin mengalihkan ke staf dengan alasan; Staf CS tidak bisa", async () => {
      const c = await conversation();
      assert.equal((await cs1Db.schema("pesan").rpc("handover_to_staff", { p_conversation_id: c.id, p_reason: "Minta bicara dengan staf" })).error?.code, "42501");
      assert.equal((await adminDb.schema("pesan").rpc("handover_to_staff", { p_conversation_id: c.id, p_reason: "Minta bicara dengan staf" })).error, null);
      const after = await conv(c.id);
      assert.equal(after.mode, "human");
      assert.equal(after.handover_reason, "Minta bicara dengan staf");
      assert.equal(after.assigned_to, null);
    });

    it("dua staf mengambil bersamaan → satu berhasil, yang lain diberi tahu", async () => {
      const c = await conversation();
      const [a, b] = await Promise.all([
        cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id }),
        cs2Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id }),
      ]);
      const errors = [a.error, b.error].filter(Boolean);
      assert.equal(errors.length, 1, "tepat satu yang gagal");
      assert.match(errors[0]!.message, /sudah diambil/);
      const owner = (await conv(c.id)).assigned_to;
      assert.ok(owner === cs1.id || owner === cs2.id);
      assert.equal((await conv(c.id)).mode, "human");
    });

    it("Staf CS dinonaktifkan → Percakapan miliknya kembali ke antrian", async () => {
      const temp = await createTestUser({ label: "cs-nonaktif-f7" });
      const tempDb = await signedInClient(temp);
      const c = await conversation();
      assert.equal((await tempDb.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id })).error, null);
      assert.equal((await adminClient().schema("pengguna").from("profiles").update({ is_active: false }).eq("id", temp.id)).error, null);
      const after = await conv(c.id);
      assert.equal(after.assigned_to, null);
      assert.equal(after.mode, "human", "tetap menunggu staf");
    });

    it("Selesaikan dan Kembalikan ke Mode AI hanya oleh pemilik atau Admin", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      assert.equal((await cs2Db.schema("pesan").rpc("resolve_conversation", { p_conversation_id: c.id })).error?.code, "42501");
      assert.equal((await cs1Db.schema("pesan").rpc("resolve_conversation", { p_conversation_id: c.id })).error, null);
      assert.equal((await conv(c.id)).status, "resolved");
      assert.equal((await conv(c.id)).assigned_to, null);

      await cs2Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      assert.equal((await adminDb.schema("pesan").rpc("return_to_ai", { p_conversation_id: c.id })).error, null);
      const back = await conv(c.id);
      assert.deepEqual([back.mode, back.assigned_to, back.handover_reason], ["ai", null, null]);
    });
  });

  describe("membalas", () => {
    it("jendela terbuka: balasan disimpan dulu (pending, Idempotency-Key) lalu dikirim dan tercatat sent dengan wamid", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      const { data, error } = await queueText(cs1Db, c.id, "Pendaftaran gelombang 2 dibuka sampai 15 Desember.");
      assert.equal(error, null);
      const messageId = (data as { message_id: string }).message_id;
      const { data: queued } = await adminClient().schema("pesan").from("messages").select("status, direction, sender, sent_by_user_id, idempotency_key").eq("id", messageId).single();
      assert.deepEqual([queued!.status, queued!.direction, queued!.sender, queued!.sent_by_user_id], ["pending", "outbound", "staff", cs1.id]);
      assert.ok(queued!.idempotency_key);
      assert.equal((await conv(c.id)).unanswered_since, null, "dibalas: keluar dari urutan belum dibalas");

      const kirimdev = new FakeKirimdev();
      const outcome = await deliverOutboundMessage({ db: sys(), kirimdev, clock, messageId });
      assert.deepEqual(outcome, { status: "sent" });
      assert.equal(kirimdev.sent[0]!.idempotencyKey, queued!.idempotency_key);
      assert.deepEqual(kirimdev.sent[0]!.message, { type: "text", to: c.phone, body: "Pendaftaran gelombang 2 dibuka sampai 15 Desember." });
      const { data: sent } = await adminClient().schema("pesan").from("messages").select("status, wamid").eq("id", messageId).single();
      assert.equal(sent!.status, "sent");
      assert.match(sent!.wamid!, /^wamid\.fake\./);
    });

    it("hanya pemilik Percakapan (atau Admin) yang bisa membalas", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      assert.equal((await queueText(cs2Db, c.id, "x")).error?.code, "42501");
      assert.equal((await queueText(adminDb, c.id, "Dari Admin")).error, null);
    });

    it("jendela tertutup: balasan bebas ditolak, Template tetap bisa", async () => {
      const c = await conversation({ hoursAgo: 25 });
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      const text = await queueText(cs1Db, c.id, "x");
      assert.equal(text.error?.code, "P0001");
      assert.match(text.error!.message, /Jendela Layanan/);
      const tpl = await cs1Db.schema("pesan").rpc("queue_outbound_message", {
        p_conversation_id: c.id,
        p_type: "template",
        p_body: "Halo Siti, pendaftaran dibuka.",
        p_payload: { template_name: "pmb_gelombang_2", language: "id", params: ["Siti"] },
      });
      assert.equal(tpl.error, null);
    });

    it("Kontak Berhenti Berlangganan tetap bisa dibalas saat jendela terbuka", async () => {
      const c = await conversation();
      await adminClient().schema("kontak").from("contacts").update({ consent_status: "opted_out" }).eq("phone_e164", c.phone);
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      assert.equal((await queueText(cs1Db, c.id, "Baik, kami tidak akan mengirim promosi lagi.")).error, null);
    });

    it("gagal permanen (outside_24h_window) → failed dengan alasan, tidak dijadwalkan ulang; kirim ulang memakai kunci baru", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      const messageId = ((await queueText(cs1Db, c.id, "x")).data as { message_id: string }).message_id;
      const kirimdev = new FakeKirimdev().willReturn({ ok: false, code: "outside_24h_window", message: "closed", retryable: false });
      assert.deepEqual(await deliverOutboundMessage({ db: sys(), kirimdev, clock, messageId }), { status: "failed", code: "outside_24h_window" });
      const { data: failed } = await adminClient().schema("pesan").from("messages").select("status, error_code, idempotency_key").eq("id", messageId).single();
      assert.deepEqual([failed!.status, failed!.error_code], ["failed", "outside_24h_window"]);
      const { count } = await adminClient().schema("sistem").from("jobs").select("id", { count: "exact", head: true }).eq("type", "send_message").contains("payload", { message_id: messageId });
      assert.equal(count, 0);

      const resend = await cs1Db.schema("pesan").rpc("prepare_resend", { p_message_id: messageId });
      assert.equal(resend.error, null);
      const { data: again } = await adminClient().schema("pesan").from("messages").select("status, error_code, idempotency_key").eq("id", messageId).single();
      assert.deepEqual([again!.status, again!.error_code], ["pending", null]);
      assert.notEqual(again!.idempotency_key, failed!.idempotency_key);
    });

    it("gagal sementara (429) → tetap pending dan dijadwalkan ulang; job mengirim dengan kunci yang sama", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      const messageId = ((await queueText(cs1Db, c.id, "x")).data as { message_id: string }).message_id;
      const kirimdev = new FakeKirimdev().willReturn({ ok: false, code: "rate_limit_exceeded", message: "slow", retryable: true, retryAfterSeconds: 7 });
      assert.deepEqual(await deliverOutboundMessage({ db: sys(), kirimdev, clock, messageId }), { status: "retrying", retryAfterSeconds: 7 });
      const { data: job } = await adminClient().schema("sistem").from("jobs").select("type, run_at").contains("payload", { message_id: messageId }).single();
      assert.equal(new Date(job!.run_at).getTime(), clock.now().getTime() + 7000);

      clock.advanceSeconds(7);
      const retry = new FakeKirimdev();
      await adminClient().schema("sistem").from("jobs").update({ type: `f7send_${accountId.slice(0, 8)}` }).contains("payload", { message_id: messageId });
      const summary = await runJobs({ db: sys(), clock, handlers: { [`f7send_${accountId.slice(0, 8)}`]: sendMessageJob(() => retry) }, types: [`f7send_${accountId.slice(0, 8)}`] });
      assert.equal(summary.done, 1);
      assert.equal(retry.sent[0]!.idempotencyKey, kirimdev.sent[0]!.idempotencyKey);
      assert.equal((await adminClient().schema("pesan").from("messages").select("status").eq("id", messageId).single()).data!.status, "sent");
      await adminClient().schema("sistem").from("jobs").delete().like("type", "f7send_%");
    });
  });

  describe("status pesan dari webhook", () => {
    it("apply_message_status tidak mundur untuk urutan acak", async () => {
      const c = await conversation();
      await cs1Db.schema("pesan").rpc("claim_conversation", { p_conversation_id: c.id });
      const messageId = ((await queueText(cs1Db, c.id, "x")).data as { message_id: string }).message_id;
      const wamid = `wamid.uji.${crypto.randomUUID()}`;
      await adminClient().schema("pesan").from("messages").update({ wamid, status: "sent" }).eq("id", messageId);
      for (const s of ["read", "delivered", "sent", "failed"]) {
        const { error } = await adminClient().schema("pesan").rpc("apply_message_status", { p_wamid: wamid, p_status: s, p_error_code: s === "failed" ? "undeliverable" : null });
        assert.equal(error, null);
      }
      const { data } = await adminClient().schema("pesan").from("messages").select("status, error_code").eq("id", messageId).single();
      assert.deepEqual(data, { status: "read", error_code: null });
      const unknown = await adminClient().schema("pesan").rpc("apply_message_status", { p_wamid: "wamid.tidak.ada", p_status: "read", p_error_code: null });
      assert.equal(unknown.data, false);
    });
  });

  it("Staf CS bisa melihat nama staf lain (tanpa email) untuk penanda 'Dipegang'", async () => {
    const own = await cs2Db.schema("pengguna").from("profiles").select("id").eq("id", cs1.id);
    assert.equal(own.data?.length, 0, "RLS profiles tetap menutup profil staf lain");
    const { data, error } = await cs2Db.schema("pengguna").rpc("staff_names", { p_ids: [cs1.id] });
    assert.equal(error, null);
    assert.deepEqual(data, [{ id: cs1.id, name: "Staf Satu" }]);
    const anon = await import("@/test/db").then((m) => m.anonClient().schema("pengguna").rpc("staff_names", { p_ids: [cs1.id] }));
    assert.ok(anon.error, "anon tidak boleh memanggil staff_names");
  });
});
