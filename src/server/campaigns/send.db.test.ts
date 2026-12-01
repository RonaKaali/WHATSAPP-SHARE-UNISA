import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, testPhone, type TestUser } from "@/test/db";
import { FakeClock, FakeKirimdev } from "@/test/fakes";
import type { SystemDb } from "@/server/system-db";
import { sendCampaignBatch } from "./send";

/**
 * Fase 10: kirim Kampanye lewat pintu masuk sendCampaignBatch dengan Kirimdev palsu. Setiap test memakai
 * nomor WhatsApp, Template, label, dan Kontak uji sendiri; job yang dibuat start_campaign langsung dihapus
 * agar runner sungguhan tidak ikut mengirim.
 */
const run = crypto.randomUUID().slice(0, 6);
const PNID = `uji-pnid-f10-${run}`;
const RATE = 600; // kapasitas 100 token, isi ulang 10 per detik
const db = () => adminClient() as unknown as SystemDb;

describe.skipIf(!hasTestDb)("Kampanye: kirim & pantau", () => {
  let admin: TestUser, cs: TestUser;
  let adminDb: SupabaseClient, csDb: SupabaseClient;
  let accountId: string, templateId: string, labelId: string;
  const contactIds: string[] = [];
  const campaignIds: string[] = [];
  const clock = new FakeClock(new Date());

  async function addContacts(n: number, consent: "opted_in" | "unknown" | "opted_out" = "opted_in", tag = labelId) {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const extra = consent === "opted_in" ? { consent_status: "opted_in", consent_at: past, consent_source: "Formulir PMB online" } : consent === "opted_out" ? { consent_status: "opted_out", consent_at: past } : {};
      const { data, error } = await adminClient()
        .schema("kontak").from("contacts")
        .insert({ phone_e164: testPhone(), name: `Uji ${i + 1}`, contact_type: "calon_mahasiswa", source: "manual", ...extra })
        .select("id")
        .single();
      assert.equal(error, null, error?.message);
      ids.push(data!.id);
      await adminClient().schema("kontak").from("contact_labels").insert({ contact_id: data!.id, label_id: tag });
    }
    contactIds.push(...ids);
    return ids;
  }

  async function newCampaign(kind: "promosi" | "informasi", filterLabel = labelId) {
    const { data, error } = await adminDb
      .schema("kampanye").from("campaigns")
      .insert({
        name: `Uji kirim ${run}-${campaignIds.length}`,
        kind,
        template_id: templateId,
        variable_mapping: [{ source: "name", value: "", fallback: "Kak" }],
        audience_filter: { label_ids: [filterLabel] },
        created_by: admin.id,
      })
      .select("id")
      .single();
    assert.equal(error, null, error?.message);
    campaignIds.push(data!.id);
    return data!.id as string;
  }

  async function start(id: string, scheduledAt: string | null = null) {
    const res = await adminDb.schema("kampanye").rpc("start_campaign", { p_campaign_id: id, p_scheduled_at: scheduledAt });
    await adminClient().schema("sistem").from("jobs").delete().like("dedupe_key", `%:${id}`);
    return res;
  }

  async function newLabel(name: string) {
    const { data } = await adminClient().schema("kontak").from("labels").insert({ name: `uji-f10-${name}-${run}` }).select("id").single();
    return data!.id as string;
  }
  const labelsToDelete: string[] = [];

  async function campaign(id: string) {
    const { data } = await adminClient().schema("kampanye").from("campaigns").select("status, paused_reason, stats").eq("id", id).single();
    return data!;
  }
  async function recipients(id: string) {
    const { data } = await adminClient()
      .schema("kampanye").from("campaign_recipients")
      .select("id, contact_id, status, error_code, idempotency_key, provider_message_id, message_id, retryable")
      .eq("campaign_id", id);
    return data ?? [];
  }
  /** Jalankan batch sampai selesai/dijeda; jam dimajukan sesuai permintaan tunggu. */
  async function drain(id: string, kirimdev: FakeKirimdev | null, max = 30) {
    let throttles = 0;
    for (let i = 0; i < max; i++) {
      const out = await sendCampaignBatch({ db: db(), kirimdev, clock, random: () => 0, campaignId: id, consecutiveThrottles: throttles, ratePerMinute: RATE });
      throttles = out.consecutiveThrottles;
      if (out.againInSeconds === null) return;
      clock.advanceSeconds(Math.max(out.againInSeconds, 1));
    }
    throw new Error("Kampanye tidak selesai");
  }

  beforeAll(async () => {
    admin = await createTestUser({ label: "admin-f10", role: "admin" });
    cs = await createTestUser({ label: "cs-f10" });
    [adminDb, csDb] = await Promise.all([signedInClient(admin), signedInClient(cs)]);
    const a = adminClient();
    const account = await a.schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji Fase 10" }).select("id").single();
    accountId = account.data!.id;
    const template = await a
      .schema("pesan").from("templates")
      .insert({ whatsapp_account_id: accountId, name: `uji_f10_${run}`, language: "id", category: "MARKETING", status: "approved", body_text: "Halo {{1}}, pendaftaran dibuka.", variable_count: 1, available: true })
      .select("id")
      .single();
    assert.equal(template.error, null, template.error?.message);
    templateId = template.data!.id;
    labelId = await newLabel("all");
    labelsToDelete.push(labelId);
  });

  afterAll(async () => {
    const a = adminClient();
    for (const id of campaignIds) await a.schema("sistem").from("jobs").delete().like("dedupe_key", `%:${id}`);
    if (campaignIds.length) await a.schema("kampanye").from("campaigns").delete().in("id", campaignIds);
    if (contactIds.length) await a.schema("kontak").from("contacts").delete().in("id", contactIds);
    if (labelsToDelete.length) await a.schema("kontak").from("labels").delete().in("id", labelsToDelete);
    await a.schema("pesan").from("templates").delete().eq("whatsapp_account_id", accountId);
    await a.schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    await deleteTestUsers();
  });

  it("kirim sekarang: penerima dibekukan, terkirim sesuai laju, pesan masuk ke Percakapan, Kampanye selesai", async () => {
    const label = await newLabel("utama");
    labelsToDelete.push(label);
    const ok = await addContacts(3, "opted_in", label);
    const [noConsent] = await addContacts(1, "unknown", label);
    const id = await newCampaign("promosi", label);

    const started = await start(id);
    assert.equal(started.error, null, started.error?.message);
    assert.deepEqual(started.data, { status: "running", recipients: 3 });
    const frozen = await recipients(id);
    assert.equal(frozen.length, 3);
    assert.ok(!frozen.some((r) => r.contact_id === noConsent), "Promosi: Kontak tanpa Persetujuan tidak dibekukan");

    // Kontak yang ditambahkan setelah mulai tidak ikut.
    await addContacts(1, "opted_in", label);

    const kirimdev = new FakeKirimdev();
    // Bucket mulai kosong: batch pertama menunggu token.
    const first = await sendCampaignBatch({ db: db(), kirimdev, clock, campaignId: id, ratePerMinute: RATE });
    assert.equal(kirimdev.sent.length, 0);
    assert.ok(first.againInSeconds! >= 1);
    clock.advanceSeconds(first.againInSeconds!);
    await drain(id, kirimdev);

    assert.equal(kirimdev.sent.length, 3);
    assert.deepEqual(new Set(kirimdev.sent.map((s) => s.message.to)).size, 3);
    const msg = kirimdev.sent[0]!.message;
    assert.equal(msg.type, "template");
    assert.match(msg.type === "template" ? msg.bodyParameters[0]! : "", /^Uji \d$/);

    const after = await recipients(id);
    assert.ok(after.every((r) => r.status === "sent" && r.provider_message_id?.startsWith("msg_fake_") && r.message_id));
    assert.deepEqual(new Set(after.map((r) => r.idempotency_key)).size, 3);
    assert.deepEqual(new Set(kirimdev.sent.map((s) => s.idempotencyKey)), new Set(after.map((r) => r.idempotency_key)));

    const { data: messages } = await adminClient()
      .schema("pesan").from("messages")
      .select("sender, body, status, provider_message_id")
      .in("id", after.map((r) => r.message_id!));
    assert.equal(messages!.length, 3);
    assert.ok(messages!.every((m) => m.sender === "campaign" && /^Halo Uji \d, pendaftaran dibuka\.$/.test(m.body ?? "")));

    const done = await campaign(id);
    assert.equal(done.status, "completed");
    assert.equal((done.stats as { sent: number; total: number }).sent, 3);
    assert.equal((done.stats as { total: number }).total, 3);
    assert.ok(ok.length === 3);
  });

  it("laju: dua runner serentak tidak mengambil lebih dari kapasitas", async () => {
    const now = new Date(clock.now().getTime() + 3_600_000).toISOString(); // bucket penuh lagi
    const take = () => adminClient().schema("sistem").rpc("take_send_tokens", { p_account_id: accountId, p_wanted: 80, p_rate_per_minute: RATE, p_now: now });
    const [a, b] = await Promise.all([take(), take()]);
    const granted = [a, b].map((r) => (r.data as { granted: number }).granted);
    assert.equal(granted[0]! + granted[1]!, 100, `kapasitas 100, dapat ${granted.join(" + ")}`);
    clock.set(now);
  });

  it("Berhenti Berlangganan setelah dibekukan → dilewati; gagal permanen & opt-out dicatat; throttle menunggu", async () => {
    const label = await newLabel("gagal");
    labelsToDelete.push(label);
    const ids = await addContacts(4, "opted_in", label);
    const id = await newCampaign("informasi", label);
    await start(id);
    await adminClient().schema("kontak").from("contacts").update({ consent_status: "opted_out", consent_at: new Date().toISOString() }).eq("id", ids[3]!);

    clock.advanceSeconds(60);
    const kirimdev = new FakeKirimdev().willReturn(
      { ok: false, code: "131056", message: "pair rate limit", retryable: true },
      { ok: false, code: "recipient_unavailable", message: "not on WhatsApp", retryable: false },
      { ok: false, code: "marketing_opted_out", message: "opted out", retryable: false },
    );
    const throttled = await sendCampaignBatch({ db: db(), kirimdev, clock, campaignId: id, ratePerMinute: RATE });
    assert.equal(throttled.againInSeconds, 30);
    assert.equal(throttled.consecutiveThrottles, 1);
    assert.ok((await recipients(id)).every((r) => r.status === "pending" || r.status === "skipped"), "penerima dikembalikan ke antrian");
    clock.advanceSeconds(30);
    await drain(id, kirimdev);

    const rows = await recipients(id);
    const by = (s: string) => rows.filter((r) => r.status === s);
    assert.equal(by("skipped").length, 1);
    assert.equal(by("skipped")[0]!.contact_id, ids[3]);
    assert.equal(by("failed").length, 2);
    assert.deepEqual(new Set(by("failed").map((r) => r.error_code)), new Set(["recipient_unavailable", "marketing_opted_out"]));
    assert.equal(by("sent").length, 1);
    // Retry memakai Idempotency-Key yang sama dengan percobaan yang di-throttle.
    assert.equal(kirimdev.sent[0]!.idempotencyKey, kirimdev.sent[1]!.idempotencyKey);
    const optedOut = rows.find((r) => r.error_code === "marketing_opted_out")!;
    const { data: contact } = await adminClient().schema("kontak").from("contacts").select("consent_status").eq("id", optedOut.contact_id).single();
    assert.equal(contact!.consent_status, "opted_out", "opt-out dari WhatsApp tercatat di Kontak");
    assert.equal((await campaign(id)).status, "completed");
  });

  it("masalah Template → Kampanye dijeda dengan alasan; Admin melanjutkan; Staf CS tidak bisa", async () => {
    const label = await newLabel("jeda");
    labelsToDelete.push(label);
    await addContacts(2, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    clock.advanceSeconds(60);
    const kirimdev = new FakeKirimdev().willReturn({ ok: false, code: "template_paused", message: "paused", retryable: false });
    await drain(id, kirimdev);
    const paused = await campaign(id);
    assert.equal(paused.status, "paused");
    assert.match(paused.paused_reason ?? "", /Template tidak bisa dipakai/);
    assert.ok((await recipients(id)).every((r) => r.status === "pending"));

    assert.equal((await csDb.schema("kampanye").rpc("resume_campaign", { p_campaign_id: id })).error?.code, "42501");
    const resumed = await adminDb.schema("kampanye").rpc("resume_campaign", { p_campaign_id: id });
    assert.equal(resumed.error, null, resumed.error?.message);
    await adminClient().schema("sistem").from("jobs").delete().like("dedupe_key", `%:${id}`);
    await drain(id, kirimdev);
    assert.equal((await campaign(id)).status, "completed");
    assert.equal((await recipients(id)).filter((r) => r.status === "sent").length, 2);
  });

  it("tanpa API key Kirimdev → dijeda dengan alasan yang jelas", async () => {
    const label = await newLabel("tanpa-key");
    labelsToDelete.push(label);
    await addContacts(1, "opted_in", label);
    const id = await newCampaign("informasi", label);
    await start(id);
    await drain(id, null);
    const c = await campaign(id);
    assert.equal(c.status, "paused");
    assert.equal(c.paused_reason, "API key Kirimdev belum dipasang.");
  });

  it("batal: penerima yang belum dikirim tidak dikirim; jadwal bisa dibatalkan kembali ke draft", async () => {
    const label = await newLabel("batal");
    labelsToDelete.push(label);
    await addContacts(2, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    assert.equal((await adminDb.schema("kampanye").rpc("cancel_campaign", { p_campaign_id: id })).error, null);
    const kirimdev = new FakeKirimdev();
    await drain(id, kirimdev);
    assert.equal(kirimdev.sent.length, 0);
    assert.equal((await campaign(id)).status, "cancelled");
    assert.ok((await recipients(id)).every((r) => r.status === "skipped"), "sisa penerima dilewati");

    const scheduled = await newCampaign("promosi", label);
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const res = await start(scheduled, at);
    assert.deepEqual(res.data, { status: "scheduled" });
    assert.equal((await adminDb.schema("kampanye").rpc("unschedule_campaign", { p_campaign_id: scheduled })).error, null);
    assert.equal((await campaign(scheduled)).status, "draft");
    assert.equal((await recipients(scheduled)).length, 0);
  });

  it("kirim ulang yang gagal sementara memakai Idempotency-Key baru", async () => {
    const label = await newLabel("ulang");
    labelsToDelete.push(label);
    await addContacts(2, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    clock.advanceSeconds(60);
    const kirimdev = new FakeKirimdev().willReturn({ ok: false, code: "quota_exceeded", message: "daily limit", retryable: true });
    await drain(id, kirimdev);
    const c = await campaign(id);
    assert.equal(c.status, "paused");
    assert.match(c.paused_reason ?? "", /Batas harian/);
    const failed = (await recipients(id)).find((r) => r.status === "failed")!;
    assert.equal(failed.retryable, true);

    const retried = await adminDb.schema("kampanye").rpc("retry_failed_recipients", { p_campaign_id: id });
    assert.equal(retried.error, null, retried.error?.message);
    assert.equal(retried.data, 1);
    await adminDb.schema("kampanye").rpc("resume_campaign", { p_campaign_id: id });
    await adminClient().schema("sistem").from("jobs").delete().like("dedupe_key", `%:${id}`);
    await drain(id, kirimdev);
    const rows = await recipients(id);
    assert.ok(rows.every((r) => r.status === "sent"));
    const again = rows.find((r) => r.id === failed.id)!;
    assert.notEqual(again.idempotency_key, failed.idempotency_key);
    assert.equal((await campaign(id)).status, "completed");
  });

  it("runner berhenti di tengah batch: penerima `queued` diambil lagi dengan Idempotency-Key yang sama", async () => {
    const label = await newLabel("macet");
    labelsToDelete.push(label);
    await addContacts(2, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    const claimed = await adminClient().schema("kampanye").rpc("claim_recipients", { p_campaign_id: id, p_limit: 2, p_now: clock.now().toISOString() });
    assert.equal(claimed.data!.length, 2);
    // Runner mati sebelum mengirim. Belum 5 menit: penerima tidak diambil runner lain.
    clock.advanceSeconds(60);
    const early = await sendCampaignBatch({ db: db(), kirimdev: new FakeKirimdev(), clock, campaignId: id, ratePerMinute: RATE });
    assert.ok(early.againInSeconds! > 0);
    clock.advanceSeconds(5 * 60);
    const kirimdev = new FakeKirimdev();
    await drain(id, kirimdev);
    assert.equal(kirimdev.sent.length, 2);
    assert.deepEqual(new Set(kirimdev.sent.map((x) => x.idempotencyKey)), new Set(claimed.data!.map((r: { idempotency_key: string }) => r.idempotency_key)));
    assert.equal((await campaign(id)).status, "completed");
  });

  it("jadwal tiba: Kampanye terjadwal mulai sendiri dan penerima dibekukan saat itu", async () => {
    const label = await newLabel("jadwal");
    labelsToDelete.push(label);
    await addContacts(1, "opted_in", label);
    const id = await newCampaign("promosi", label);
    const res = await start(id, new Date(Date.now() + 3_600_000).toISOString());
    assert.deepEqual(res.data, { status: "scheduled" });
    await addContacts(1, "opted_in", label); // ditambahkan sebelum jadwal tiba → ikut
    const begun = await adminClient().schema("kampanye").rpc("begin_scheduled_campaign", { p_campaign_id: id, p_now: new Date().toISOString() });
    assert.equal(begun.error, null, begun.error?.message);
    await adminClient().schema("sistem").from("jobs").delete().like("dedupe_key", `%:${id}`);
    assert.equal((await campaign(id)).status, "running");
    assert.equal((await recipients(id)).length, 2);
  });

  it("Fase 8: statistik Kampanye selesai tidak berubah setelah Kontak penerima dihapus permanen", async () => {
    const label = await newLabel("hapus");
    labelsToDelete.push(label);
    const ids = await addContacts(2, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    clock.advanceSeconds(60);
    await drain(id, new FakeKirimdev());
    const before = (await campaign(id)).stats;
    assert.equal((before as { sent: number }).sent, 2);

    const { data: contact } = await adminClient().schema("kontak").from("contacts").select("phone_e164").eq("id", ids[0]!).single();
    const del = await adminDb.schema("kontak").rpc("delete_contact_permanently", { p_contact_id: ids[0]!, p_confirm_phone: contact!.phone_e164 });
    assert.equal(del.error, null, del.error?.message);
    assert.equal((await recipients(id)).length, 1, "baris penerima milik Kontak itu ikut terhapus");
    assert.deepEqual((await campaign(id)).stats, before, "statistik tersimpan tidak berubah");
  });

  it("message.sent menghubungkan wamid; status Terkirim & Dibaca masuk ke penerima dan statistik", async () => {
    const label = await newLabel("status");
    labelsToDelete.push(label);
    await addContacts(1, "opted_in", label);
    const id = await newCampaign("promosi", label);
    await start(id);
    clock.advanceSeconds(60);
    // Respons kirim tanpa wamid (seperti Kirimdev bila Meta belum menjawab).
    const kirimdev = new FakeKirimdev().willReturn({ ok: true, wamid: null, providerId: `msg_link_${run}` });
    await drain(id, kirimdev);
    const wamid = `wamid.link.${run}`;
    const linked = await adminClient().schema("pesan").rpc("link_provider_message", { p_provider_id: `msg_link_${run}`, p_wamid: wamid });
    assert.equal(linked.data, true);
    for (const status of ["delivered", "read"]) {
      const r = await adminClient().schema("pesan").rpc("apply_message_status", { p_wamid: wamid, p_status: status, p_error_code: null } as never);
      assert.equal(r.error, null, r.error?.message);
    }
    const [row] = await recipients(id);
    assert.equal(row!.status, "read");
    const stats = (await campaign(id)).stats as { read: number; sent: number };
    assert.equal(stats.read, 1);
  });
});
