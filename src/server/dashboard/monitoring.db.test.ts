import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";
import { parseAdminOverview, parseIntegrationHealth } from "./monitoring";

/**
 * Angka Dashboard diuji terhadap data contoh. Database dipakai bersama produksi, jadi data contoh diberi waktu
 * tahun 2099 dan periode yang diuji juga 2099: angka berbasis periode hanya menghitung data contoh. Angka tanpa
 * periode (Kampanye aktif, menunggu staf) diuji sebagai selisih terhadap hitungan sebelum data contoh dibuat.
 * Kampanye contoh berstatus "paused" dan tanpa penerima pending, jadi runner produksi tidak mengirim apa pun.
 */
const PNID = `uji-pnid-f13-${crypto.randomUUID().slice(0, 8)}`;
const FROM = "2099-03-01T00:00:00Z";
const MONTH = "2099-03-01T00:00:00Z";
const at = (d: string) => `2099-${d}Z`;
const phones: string[] = [];
const campaignIds: string[] = [];
const aiRunIds: string[] = [];
const eventIds: number[] = [];
let accountId: string;
let admin: TestUser, cs: TestUser;
let adminDb: SupabaseClient, csDb: SupabaseClient;
let conv: { waiting: string; mine: string; aiFresh: string };
let originalAuto: boolean;

async function overview(db: SupabaseClient, stuckBefore = new Date(Date.now() - 5 * 60_000).toISOString()) {
  const { data, error } = await db.schema("sistem").rpc("dashboard_admin", { p_from: FROM, p_month_start: MONTH, p_stuck_before: stuckBefore });
  assert.equal(error, null, error?.message);
  return parseAdminOverview(data);
}

async function contact(name: string) {
  const phone = testPhone();
  phones.push(phone);
  const { data, error } = await adminClient().schema("kontak").from("contacts").insert({ phone_e164: phone, name, source: "manual" }).select("id").single();
  assert.equal(error, null, error?.message);
  return data!.id as string;
}

async function conversation(contactId: string, fields: Record<string, unknown>) {
  const { data, error } = await adminClient().schema("pesan").from("conversations").insert({ contact_id: contactId, whatsapp_account_id: accountId, ...fields }).select("id").single();
  assert.equal(error, null, error?.message);
  return data!.id as string;
}

describe.skipIf(!hasTestDb)("Dashboard & Pemantauan (Fase 13)", () => {
  let before: Awaited<ReturnType<typeof overview>>;

  beforeAll(async () => {
    const a = adminClient();
    admin = await createTestUser({ label: "admin-f13", role: "admin" });
    cs = await createTestUser({ label: "cs-f13" });
    [adminDb, csDb] = await Promise.all([signedInClient(admin), signedInClient(cs)]);
    const { data: s } = await a.schema("sistem").from("ai_settings").select("auto_reply_enabled").single();
    originalAuto = s!.auto_reply_enabled;
    await a.schema("sistem").from("ai_settings").update({ auto_reply_enabled: false }).eq("id", true);
    before = await overview(adminDb);

    const acc = await a.schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji Fase 13" }).select("id").single();
    accountId = acc.data!.id;
    const [c1, c2, c3, c4] = await Promise.all([contact("Uji F13 Satu"), contact("Uji F13 Dua"), contact("Uji F13 Tiga"), contact("Uji F13 Empat")]);
    const recent = new Date(Date.now() - 60_000).toISOString();
    conv = {
      waiting: await conversation(c1, { mode: "human", unanswered_since: recent }),
      mine: await conversation(c2, { mode: "human", assigned_to: cs.id, unanswered_since: recent }),
      aiFresh: await conversation(c3, { mode: "ai", unanswered_since: recent }),
    };

    const msg = (sender: string, status: string, createdAt: string) => ({
      conversation_id: conv.waiting, direction: "outbound", sender, type: "text", body: "uji", status, idempotency_key: crypto.randomUUID(), created_at: createdAt,
    });
    const m = await a.schema("pesan").from("messages").insert([
      msg("staff", "sent", at("03-02T01:00:00")),
      msg("staff", "read", at("03-03T01:00:00")),
      msg("staff", "failed", at("03-03T02:00:00")),
      msg("staff", "sent", at("02-15T01:00:00")), // sebelum periode
      msg("ai", "delivered", at("03-04T01:00:00")),
      msg("system", "failed", at("03-04T02:00:00")),
      msg("campaign", "sent", at("03-04T03:00:00")), // pesan Kampanye dihitung dari penerima, bukan di sini
    ]);
    assert.equal(m.error, null, m.error?.message);

    const camp = await a.schema("kampanye").from("campaigns").insert({ name: `Uji F13 Gelombang ${PNID}`, kind: "promosi" }).select("id").single();
    assert.equal(camp.error, null, camp.error?.message);
    campaignIds.push(camp.data!.id);
    await a.schema("kampanye").from("campaigns").update({ status: "paused", started_at: at("03-05T01:00:00") }).eq("id", camp.data!.id);
    const r = await a.schema("kampanye").from("campaign_recipients").insert([
      { campaign_id: camp.data!.id, contact_id: c1, status: "read", sent_at: at("03-05T01:01:00"), replied_at: at("03-05T05:00:00") },
      { campaign_id: camp.data!.id, contact_id: c2, status: "delivered", sent_at: at("03-05T01:02:00") },
      { campaign_id: camp.data!.id, contact_id: c3, status: "failed", failed_at: at("03-06T01:00:00") },
      { campaign_id: camp.data!.id, contact_id: c4, status: "sent", sent_at: at("02-20T01:00:00") }, // sebelum periode
    ]);
    assert.equal(r.error, null, r.error?.message);

    const run = (o: Record<string, unknown>) => ({ model: "uji/model", is_playground: false, conversation_id: conv.waiting, intent: "registration_interest", outcome: "replied", ...o });
    const runs = await a.schema("sistem").from("ai_runs").insert([
      run({ cost: 0.01, created_at: at("03-08T01:00:00") }),
      run({ cost: 0.02, outcome: "handover", created_at: at("03-09T01:00:00") }),
      run({ conversation_id: conv.mine, cost: null, created_at: at("03-09T02:00:00") }),
      run({ conversation_id: null, is_playground: true, cost: 0.005, created_at: at("03-09T03:00:00") }),
      run({ conversation_id: conv.aiFresh, intent: "question", cost: 1, created_at: at("02-10T01:00:00") }), // bulan lalu
    ]).select("id");
    assert.equal(runs.error, null, runs.error?.message);
    aiRunIds.push(...runs.data!.map((x) => x.id));
  });

  afterAll(async () => {
    const a = adminClient();
    await a.schema("sistem").from("ai_settings").update({ auto_reply_enabled: originalAuto }).eq("id", true);
    if (aiRunIds.length) await a.schema("sistem").from("ai_runs").delete().in("id", aiRunIds);
    if (campaignIds.length) await a.schema("kampanye").from("campaigns").delete().in("id", campaignIds);
    if (phones.length) await a.schema("kontak").from("contacts").delete().in("phone_e164", phones);
    if (accountId) await a.schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    if (eventIds.length) {
      await a.schema("sistem").from("jobs").delete().in("dedupe_key", eventIds.map((id) => `reprocess_webhook_event:${id}`));
      await a.schema("sistem").from("webhook_events").delete().in("id", eventIds);
    }
    await deleteTestUsers();
  });

  it("Admin: angka per periode sesuai data contoh", async () => {
    const o = await overview(adminDb);
    assert.deepEqual(o.campaignMessages, { sent: 2, failed: 1 }, "penerima Kampanye: terkirim di periode, gagal di periode");
    assert.deepEqual(o.chatMessages.staff, { sent: 2, failed: 1 }, "pesan staf sebelum periode tidak dihitung");
    assert.deepEqual(o.chatMessages.ai, { sent: 1, failed: 0 });
    assert.deepEqual(o.chatMessages.system, { sent: 0, failed: 1 });
    assert.equal(o.registrationInterest, 2, "dihitung per Percakapan, tanpa Uji coba AI");
    assert.deepEqual(o.aiMonth, { cost: 0.035, costPlayground: 0.005, runs: 4, replied: 2, handover: 1 });
  });

  it("Admin: tingkat balasan per Kampanye memakai semua penerima Kampanye; Kampanye aktif & antrian sebagai selisih", async () => {
    const o = await overview(adminDb);
    const c = o.campaigns.find((x) => x.id === campaignIds[0]);
    assert.ok(c, "Kampanye contoh ada di daftar terbaru");
    assert.equal(o.campaigns[0]!.id, campaignIds[0], "urut dari yang terakhir dimulai");
    assert.deepEqual({ sent: c.sent, replied: c.replied, status: c.status }, { sent: 3, replied: 1, status: "paused" });
    assert.equal(o.activeCampaigns.paused - before.activeCampaigns.paused, 1);
    // Balasan otomatis mati: Percakapan Mode AI yang belum dibalas ikut menunggu staf; yang dipegang staf tidak.
    assert.equal(o.waiting - before.waiting, 2);
  });

  it("balasan otomatis menyala: Mode AI yang baru masuk tidak dihitung, yang macet > 5 menit dihitung", async () => {
    const a = adminClient();
    await a.schema("sistem").from("ai_settings").update({ auto_reply_enabled: true }).eq("id", true);
    try {
      const stuckBefore = new Date(Date.now() - 5 * 60_000).toISOString();
      const fresh = await overview(adminDb, stuckBefore);
      await a.schema("pesan").from("conversations").update({ unanswered_since: new Date(Date.now() - 10 * 60_000).toISOString() }).eq("id", conv.aiFresh);
      const stuck = await overview(adminDb, stuckBefore);
      assert.equal(stuck.waiting - fresh.waiting, 1, "Mode AI yang baru masuk tidak dihitung; setelah macet > 5 menit dihitung");
        } finally {
      await a.schema("sistem").from("ai_settings").update({ auto_reply_enabled: false }).eq("id", true);
      await a.schema("pesan").from("conversations").update({ unanswered_since: new Date(Date.now() - 60_000).toISOString() }).eq("id", conv.aiFresh);
    }
  });

  it("Staf CS tidak bisa membaca angka Admin maupun status integrasi", async () => {
    const calls = await Promise.all([
      csDb.schema("sistem").rpc("dashboard_admin", { p_from: FROM, p_month_start: MONTH, p_stuck_before: FROM }),
      csDb.schema("sistem").rpc("integration_health"),
      csDb.schema("sistem").rpc("list_webhook_events", { p_status: null, p_before: null, p_limit: 5 }),
      csDb.schema("sistem").rpc("reprocess_webhook_event", { p_id: 1 }),
    ]);
    for (const c of calls) assert.equal(c.error?.code, "42501");
  });

  it("Staf CS: antrian Menunggu staf & Percakapan miliknya terbaca lewat RLS", async () => {
    const mine = await csDb.schema("pesan").from("conversations").select("id", { count: "exact", head: true }).eq("status", "open").eq("assigned_to", cs.id);
    assert.equal(mine.count, 1);
    const waiting = await csDb.schema("pesan").from("conversations").select("id").eq("status", "open").is("assigned_to", null).not("unanswered_since", "is", null).eq("id", conv.waiting);
    assert.equal(waiting.data?.length, 1);
  });

  it("Integrasi: kesehatan, log per status, dan proses ulang event gagal", async () => {
    const a = adminClient();
    const ins = await a.schema("sistem").from("webhook_events").insert([
      { event_id: `uji-f13-gagal-${PNID}`, event_type: "message.received", source: "kirim", payload: {}, status: "failed", error: "uji gagal" },
      { event_id: `uji-f13-ok-${PNID}`, event_type: "message.status", source: "kirim", payload: {}, status: "processed" },
    ]).select("id, status");
    assert.equal(ins.error, null, ins.error?.message);
    eventIds.push(...ins.data!.map((e) => e.id));
    const failedId = ins.data!.find((e) => e.status === "failed")!.id;
    const okId = ins.data!.find((e) => e.status === "processed")!.id;

    const health = parseIntegrationHealth((await adminDb.schema("sistem").rpc("integration_health")).data);
    assert.ok(health.lastWebhookAt, "waktu webhook terakhir terisi");
    assert.ok(health.eventsFailed24h >= 1);
    assert.ok(health.webhookAlertHours >= 1);
    assert.ok(health.whatsappAccounts >= 1);

    const failedLog = await adminDb.schema("sistem").rpc("list_webhook_events", { p_status: "failed", p_before: null, p_limit: 200 });
    assert.equal(failedLog.error, null, failedLog.error?.message);
    assert.ok(failedLog.data!.some((e: { id: number }) => e.id === failedId));
    assert.ok(failedLog.data!.every((e: { status: string }) => e.status === "failed"), "filter status");
    assert.ok(!("payload" in (failedLog.data![0] as object)), "isi payload tidak ikut");

    assert.equal((await adminDb.schema("sistem").rpc("reprocess_webhook_event", { p_id: okId })).data, false, "event yang sudah diproses tidak diulang");
    const again = await adminDb.schema("sistem").rpc("reprocess_webhook_event", { p_id: failedId });
    assert.equal(again.error, null, again.error?.message);
    assert.equal(again.data, true);
    const { data: job } = await a.schema("sistem").from("jobs").select("type, payload").eq("dedupe_key", `reprocess_webhook_event:${failedId}`).single();
    assert.deepEqual(job, { type: "process_webhook_event", payload: { webhook_event_id: failedId } });
  });
});
