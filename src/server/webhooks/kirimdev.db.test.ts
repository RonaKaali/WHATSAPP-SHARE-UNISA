import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import { adminClient, hasTestDb, testPhone } from "@/test/db";
import { FakeClock, signedKirimWebhook } from "@/test/fakes";
import { handleKirimWebhook } from "./kirimdev";
import { RetryLater, runJobs, type JobHandler } from "@/server/jobs/runner";
import { JOB_HANDLERS } from "@/server/jobs/handlers";
import type { SystemDb } from "@/server/system-db";

/**
 * Alur Fase 5 lewat pintu masuknya: webhook Kirimdev → webhook_events + job → job runner → Kontak,
 * Percakapan, dan pesan. Hanya Clock yang dipalsukan; tanda tangan dibuat seperti Kirimdev.
 */
const SECRET = "whsec_uji_fase5";
const PNID = `uji-pnid-${crypto.randomUUID().slice(0, 8)}`;
// Mulai dari waktu nyata: job dibuat dengan run_at = now() di database.
const testStart = new Date();
// Satu menit ke depan agar job yang baru dibuat (run_at = now() di database) sudah siap diambil.
const clock = new FakeClock(new Date(testStart.getTime() + 60_000));
const db = () => adminClient() as unknown as SystemDb;
const phones: string[] = [];
const eventIds: number[] = [];
let accountId: string;

const nowSeconds = () => Math.floor(clock.now().getTime() / 1000);

function textEvent(phoneDigits: string, wamid: string, body = "Assalamualaikum, mau tanya pendaftaran", pnid = PNID) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "622200000", phone_number_id: pnid },
              contacts: [{ wa_id: phoneDigits, profile: { name: "Calon Uji" } }],
              messages: [{ from: phoneDigits, id: wamid, timestamp: String(nowSeconds() - 5), type: "text", text: { body } }],
            },
          },
        ],
      },
    ],
  };
}

async function deliver(body: unknown, opts: { secret?: string; eventId?: string; event?: string; at?: number } = {}) {
  const req = signedKirimWebhook({ body, secret: opts.secret ?? SECRET, nowSeconds: opts.at ?? nowSeconds(), eventId: opts.eventId, event: opts.event });
  return { req, res: await handleKirimWebhook(req, { db: db(), clock, secrets: [SECRET] }) };
}

async function eventByKey(key: string) {
  const { data } = await adminClient().schema("sistem").from("webhook_events").select("id, status, error").eq("event_id", key).maybeSingle();
  if (data) eventIds.push(data.id);
  return data;
}

/** Jalankan runner hanya untuk job milik event test ini, agar tidak menyentuh job lain di database bersama. */
async function processEvent(eventId: number, handlers = JOB_HANDLERS) {
  const { data: jobs } = await adminClient().schema("sistem").from("jobs").select("id").eq("type", "process_webhook_event").contains("payload", { webhook_event_id: eventId });
  const type = `uji_pwe_${eventId}`;
  await adminClient().schema("sistem").from("jobs").update({ type }).in("id", (jobs ?? []).map((j) => j.id));
  return runJobs({ db: db(), clock, handlers: { [type]: handlers.process_webhook_event! }, types: [type] });
}

function digits(e164: string) {
  return e164.slice(1);
}

describe.skipIf(!hasTestDb)("Webhook Kirimdev → job runner → Inbox", () => {
  beforeAll(async () => {
    const { data, error } = await adminClient().schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji Fase 5" }).select("id").single();
    assert.equal(error, null);
    accountId = data!.id;
  });

  afterAll(async () => {
    const admin = adminClient();
    if (phones.length) await admin.schema("kontak").from("contacts").delete().in("phone_e164", phones);
    await admin.schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    if (eventIds.length) {
      // Termasuk job milik event yang sengaja tidak diproses (kiriman ulang, status).
      await admin.schema("sistem").from("jobs").delete().in("payload->>webhook_event_id", eventIds.map(String));
      await admin.schema("sistem").from("webhook_events").delete().in("id", eventIds);
    }
    await admin.schema("sistem").from("jobs").delete().like("type", "uji_%");
    await admin.schema("sistem").from("runner_heartbeats").delete().gte("started_at", testStart.toISOString());
  });

  it("pesan teks dari nomor baru: 200, lalu runner membuat Kontak Belum Dikenal, Percakapan, dan pesan", async () => {
    const phone = testPhone();
    phones.push(phone);
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    const { res } = await deliver(textEvent(digits(phone), wamid), { eventId: wamid });
    assert.deepEqual(res, { status: 200, body: { received: true, duplicate: false } });

    const event = await eventByKey(`message.received:${wamid}`);
    assert.equal(event!.status, "received", "endpoint tidak memproses langsung; job yang memproses");
    const { data: before } = await adminClient().schema("kontak").from("contacts").select("id").eq("phone_e164", phone);
    assert.deepEqual(before, []);

    const summary = await processEvent(event!.id);
    assert.equal(summary.done, 1);
    assert.equal((await eventByKey(`message.received:${wamid}`))!.status, "processed");

    const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id, source, contact_type, name, last_inbound_at").eq("phone_e164", phone).single();
    assert.equal(contact!.source, "inbound");
    assert.equal(contact!.contact_type, "unknown");
    assert.equal(contact!.name, "Calon Uji");
    assert.equal(new Date(contact!.last_inbound_at!).getTime(), (nowSeconds() - 5) * 1000);
    const { data: msgs } = await adminClient().schema("pesan").from("messages").select("wamid, body, conversations!inner(contact_id, whatsapp_account_id)").eq("wamid", wamid);
    assert.equal(msgs!.length, 1);
    assert.equal(msgs![0]!.body, "Assalamualaikum, mau tanya pendaftaran");
  });

  it("event yang dikirim ulang (ID sama) disimpan dan diproses sekali", async () => {
    const phone = testPhone();
    phones.push(phone);
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    const body = textEvent(digits(phone), wamid);
    const first = await deliver(body, { eventId: wamid });
    clock.advanceSeconds(30);
    const second = await deliver(body, { eventId: wamid });
    assert.equal(first.res.status, 200);
    assert.deepEqual(second.res, { status: 200, body: { received: true, duplicate: true } });
    const event = await eventByKey(`message.received:${wamid}`);
    const { count } = await adminClient().schema("sistem").from("jobs").select("id", { count: "exact", head: true }).contains("payload", { webhook_event_id: event!.id });
    assert.equal(count, 1);
  });

  it("tanda tangan tidak valid → 401 dan tidak disimpan", async () => {
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    const { res } = await deliver(textEvent("6281100000000", wamid), { secret: "whsec_salah", eventId: wamid });
    assert.equal(res.status, 401);
    assert.equal(await eventByKey(`message.received:${wamid}`), null);

    const old = await deliver(textEvent("6281100000000", wamid), { eventId: wamid, at: nowSeconds() - 301 });
    assert.equal(old.res.status, 401, "timestamp lebih dari 300 detik ditolak");
  });

  it("tanpa secret terpasang → 503 (Kirimdev akan mengirim ulang nanti)", async () => {
    const req = signedKirimWebhook({ body: {}, secret: SECRET, nowSeconds: nowSeconds() });
    const res = await handleKirimWebhook(req, { db: db(), clock, secrets: [] });
    assert.equal(res.status, 503);
  });

  it("phone_number_id tidak dikenal → event ignored tanpa diulang", async () => {
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    await deliver(textEvent("6281100000001", wamid, "x", "pnid-tak-dikenal"), { eventId: wamid });
    const event = await eventByKey(`message.received:${wamid}`);
    const summary = await processEvent(event!.id);
    assert.equal(summary.done, 1);
    const after = await eventByKey(`message.received:${wamid}`);
    assert.equal(after!.status, "ignored");
    assert.match(after!.error!, /belum terdaftar/);
  });

  it("pesan non-teks tersimpan dengan tipe; payload rusak → event failed dengan error", async () => {
    const phone = testPhone();
    phones.push(phone);
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    const body = textEvent(digits(phone), wamid);
    const msg = body.entry[0]!.changes[0]!.value.messages[0] as Record<string, unknown>;
    delete msg.text;
    msg.type = "image";
    msg.image = { id: "MEDIA", mime_type: "image/jpeg" };
    await deliver(body, { eventId: wamid });
    await processEvent((await eventByKey(`message.received:${wamid}`))!.id);
    const { data: saved } = await adminClient().schema("pesan").from("messages").select("type, body").eq("wamid", wamid).single();
    assert.deepEqual(saved, { type: "image", body: null });

    const brokenId = `wamid.uji.${crypto.randomUUID()}`;
    await deliver({ object: "whatsapp_business_account", entry: [] }, { eventId: brokenId });
    await processEvent((await eventByKey(`message.received:${brokenId}`))!.id);
    const broken = await eventByKey(`message.received:${brokenId}`);
    assert.equal(broken!.status, "failed");
    assert.match(broken!.error!, /Tidak ada pesan/);
  });

  it("message.status disimpan (dibedakan per status) dan ditandai ignored sampai fase Kampanye", async () => {
    const wamid = `wamid.uji.${crypto.randomUUID()}`;
    const status = (s: string) => ({ object: "whatsapp_business_account", entry: [{ id: "W", changes: [{ field: "messages", value: { statuses: [{ id: wamid, status: s, timestamp: "1", recipient_id: "62811" }] } }] }] });
    await deliver(status("delivered"), { event: "message.status", eventId: wamid });
    await deliver(status("read"), { event: "message.status", eventId: wamid });
    assert.ok(await eventByKey(`message.status:${wamid}:delivered`));
    const read = await eventByKey(`message.status:${wamid}:read`);
    await processEvent(read!.id);
    assert.equal((await eventByKey(`message.status:${wamid}:read`))!.status, "ignored");
  });

  describe("job runner", () => {
    it("berhenti mengambil job setelah batas waktu; job yang belum dijalankan dikembalikan ke antrian", async () => {
      const type = `uji_deadline_${crypto.randomUUID().slice(0, 6)}`;
      await adminClient().schema("sistem").from("jobs").insert(Array.from({ length: 4 }, (_, i) => ({ type, payload: { i } })));
      const slow: JobHandler = async () => clock.advanceSeconds(30);
      const summary = await runJobs({ db: db(), clock, handlers: { [type]: slow }, types: [type] });
      assert.equal(summary.done, 2, "30 + 30 detik melewati batas 50 detik");
      assert.equal(summary.stoppedBy, "deadline");
      const { data } = await adminClient().schema("sistem").from("jobs").select("status, attempts").eq("type", type).order("id");
      assert.deepEqual(
        data!.map((j) => j.status),
        ["done", "done", "pending", "pending"],
      );
      assert.deepEqual(
        data!.slice(2).map((j) => j.attempts),
        [0, 0],
        "job yang dikembalikan tidak dihitung sebagai percobaan",
      );
    });

    it("handler meminta tunggu (Retry-After) → job dijadwalkan ulang setelah jeda itu", async () => {
      const type = `uji_retryafter_${crypto.randomUUID().slice(0, 6)}`;
      await adminClient().schema("sistem").from("jobs").insert({ type });
      const limited: JobHandler = async () => {
        throw new RetryLater("Kirimdev membatasi permintaan", 42);
      };
      const summary = await runJobs({ db: db(), clock, handlers: { [type]: limited }, types: [type] });
      assert.equal(summary.retried, 1);
      const { data } = await adminClient().schema("sistem").from("jobs").select("status, run_at").eq("type", type).single();
      assert.equal(data!.status, "pending");
      assert.equal(new Date(data!.run_at).getTime(), clock.now().getTime() + 42_000);
    });

    it("job gagal diulang dengan jeda bertahap sampai max_attempts, lalu failed dengan error tersimpan", async () => {
      const type = `uji_retry_${crypto.randomUUID().slice(0, 6)}`;
      await adminClient().schema("sistem").from("jobs").insert({ type, max_attempts: 3 });
      const failing: JobHandler = async () => {
        throw new Error("Kirimdev sedang gangguan");
      };
      const run = () => runJobs({ db: db(), clock, handlers: { [type]: failing }, types: [type] });

      assert.equal((await run()).retried, 1);
      const { data: afterFirst } = await adminClient().schema("sistem").from("jobs").select("status, run_at, attempts").eq("type", type).single();
      assert.equal(afterFirst!.status, "pending");
      assert.equal(new Date(afterFirst!.run_at).getTime(), clock.now().getTime() + 10_000);

      assert.equal((await run()).retried, 0, "belum waktunya diulang");
      clock.advanceSeconds(10);
      assert.equal((await run()).retried, 1);
      clock.advanceSeconds(30);
      assert.equal((await run()).failed, 1);
      const { data: final } = await adminClient().schema("sistem").from("jobs").select("status, attempts, last_error").eq("type", type).single();
      assert.deepEqual(final, { status: "failed", attempts: 3, last_error: "Kirimdev sedang gangguan" });
    });
  });

  describe("Kata Kunci Berhenti", () => {
    const replyIds: string[] = [];
    afterAll(async () => {
      if (replyIds.length) await adminClient().schema("sistem").from("jobs").delete().in("payload->>message_id", replyIds);
    });

    /** Kirim pesan teks dari nomor baru lewat webhook, proses event-nya, dan kembalikan Kontak + Percakapan. */
    async function inbound(body: string, opts: { consent?: "opted_in" } = {}) {
      const phone = testPhone();
      phones.push(phone);
      if (opts.consent) {
        await adminClient().schema("kontak").from("contacts").insert({
          phone_e164: phone,
          name: "Kontak Setuju",
          source: "manual",
          consent_status: "opted_in",
          consent_at: new Date(testStart.getTime() - 86_400_000).toISOString(),
          consent_source: "Formulir PMB online",
        });
      }
      const wamid = `wamid.uji.${crypto.randomUUID()}`;
      await deliver(textEvent(digits(phone), wamid, body), { eventId: wamid });
      const event = await eventByKey(`message.received:${wamid}`);
      await processEvent(event!.id);
      const { data: contact } = await adminClient().schema("kontak").from("contacts").select("id, consent_status, consent_source").eq("phone_e164", phone).single();
      const { data: conv } = await adminClient().schema("pesan").from("conversations").select("id, unanswered_since").eq("contact_id", contact!.id).single();
      const { data: replies } = await adminClient()
        .schema("pesan").from("messages")
        .select("id, sender, status, body, idempotency_key")
        .eq("conversation_id", conv!.id)
        .eq("direction", "outbound");
      replyIds.push(...(replies ?? []).map((r) => r.id));
      const { data: events } = await adminClient().schema("kontak").from("consent_events").select("status, source").eq("contact_id", contact!.id);
      return { phone, wamid, contact: contact!, conv: conv!, replies: replies ?? [], events: events ?? [] };
    }

    it('"stop" → Berhenti Berlangganan, riwayat Persetujuan, satu konfirmasi diantrikan, tidak masuk antrian staf', async () => {
      const r = await inbound("stop", { consent: "opted_in" });
      assert.equal(r.contact.consent_status, "opted_out");
      assert.equal(r.contact.consent_source, "Kata Kunci Berhenti");
      assert.ok(r.events.some((e) => e.status === "opted_out" && e.source === "Kata Kunci Berhenti"));
      assert.equal(r.replies.length, 1);
      assert.equal(r.replies[0]!.sender, "system");
      assert.equal(r.replies[0]!.status, "pending");
      assert.ok(r.replies[0]!.idempotency_key, "kunci idempotensi disimpan sebelum dikirim");
      assert.equal(r.conv.unanswered_since, null);
      const { data: jobs } = await adminClient().schema("sistem").from("jobs").select("status").eq("type", "send_message").eq("payload->>message_id", r.replies[0]!.id);
      assert.deepEqual(jobs, [{ status: "pending" }]);
    });

    it('" BERHENTI " dengan spasi tepi dan huruf besar → Berhenti Berlangganan', async () => {
      const r = await inbound("  BERHENTI \n");
      assert.equal(r.contact.consent_status, "opted_out");
      assert.equal(r.replies.length, 1);
    });

    it('"stop dulu ya" bukan Kata Kunci Berhenti', async () => {
      const r = await inbound("stop dulu ya", { consent: "opted_in" });
      assert.equal(r.contact.consent_status, "opted_in");
      assert.equal(r.replies.length, 0);
      assert.notEqual(r.conv.unanswered_since, null, "tetap menunggu dibalas staf");
    });

    it("diproses ulang (job diulang) → tetap satu konfirmasi dan satu riwayat Persetujuan", async () => {
      const r = await inbound("Stop");
      const again = await adminClient().schema("pesan").rpc("apply_stop_keyword", { p_wamid: r.wamid });
      assert.equal(again.error, null);
      assert.equal((again.data as { changed: boolean }).changed, false);
      const { count: replies } = await adminClient()
        .schema("pesan").from("messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", r.conv.id)
        .eq("direction", "outbound");
      assert.equal(replies, 1);
      const { count: events } = await adminClient()
        .schema("kontak").from("consent_events")
        .select("id", { count: "exact", head: true })
        .eq("contact_id", r.contact.id)
        .eq("status", "opted_out");
      assert.equal(events, 1);
    });

    it("hanya service role yang boleh memanggil apply_stop_keyword", async () => {
      const { anonClient } = await import("@/test/db");
      const { error } = await anonClient().schema("pesan").rpc("apply_stop_keyword", { p_wamid: "wamid.apa.saja" });
      assert.ok(error);
    });
  });
});

describe.skipIf(!hasTestDb)("Fase 10: message.sent, status Kampanye, dan Atribusi Kampanye", () => {
  let campaignId: string, recipientId: string, contactId: string, phone: string;
  const providerId = `msg_uji_${crypto.randomUUID().slice(0, 8)}`;
  const wamid = `wamid.uji.f10.${crypto.randomUUID()}`;
  const pnid = `uji-pnid-f10-${crypto.randomUUID().slice(0, 8)}`;
  let f10AccountId: string;

  beforeAll(async () => {
    const a = adminClient();
    f10AccountId = (await a.schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: pnid, name: "Uji Fase 10" }).select("id").single()).data!.id;
    phone = testPhone();
    phones.push(phone);
    const contact = await a.schema("kontak").from("contacts").insert({ phone_e164: phone, name: "Uji Atribusi", contact_type: "calon_mahasiswa", source: "manual" }).select("id").single();
    contactId = contact.data!.id;
    const campaign = await a.schema("kampanye").from("campaigns").insert({ name: `Uji atribusi ${providerId}`, kind: "informasi" }).select("id").single();
    campaignId = campaign.data!.id;
    await a.schema("kampanye").from("campaigns").update({ status: "completed", started_at: new Date(Date.now() - 7_200_000).toISOString(), completed_at: new Date(Date.now() - 3_000_000).toISOString() }).eq("id", campaignId);
    const recipient = await a
      .schema("kampanye").from("campaign_recipients")
      .insert({ campaign_id: campaignId, contact_id: contactId, status: "sent", sent_at: new Date(Date.now() - 3_600_000).toISOString(), provider_message_id: providerId })
      .select("id")
      .single();
    assert.equal(recipient.error, null, recipient.error?.message);
    recipientId = recipient.data!.id;
  });

  afterAll(async () => {
    const a = adminClient();
    await a.schema("kampanye").from("campaigns").delete().eq("id", campaignId);
    await a.schema("kontak").from("contacts").delete().eq("id", contactId);
    await a.schema("pesan").from("whatsapp_accounts").delete().eq("id", f10AccountId);
    if (eventIds.length) {
      await a.schema("sistem").from("jobs").delete().in("payload->>webhook_event_id", eventIds.map(String));
      await a.schema("sistem").from("webhook_events").delete().in("id", eventIds);
    }
    await a.schema("sistem").from("jobs").delete().like("type", "uji_%");
    await a.schema("sistem").from("runner_heartbeats").delete().gte("started_at", testStart.toISOString());
  });

  const statusEvent = (s: string) => ({ object: "whatsapp_business_account", entry: [{ id: "W", changes: [{ field: "messages", value: { statuses: [{ id: wamid, status: s, timestamp: String(nowSeconds()), recipient_id: "62811" }] } }] }] });
  const recipient = async () =>
    (await adminClient().schema("kampanye").from("campaign_recipients").select("status, wamid, replied_at").eq("id", recipientId).single()).data!;

  it("status datang sebelum wamid dikenal → ignored; message.sent menghubungkan dan memproses ulang status itu", async () => {
    await deliver(statusEvent("delivered"), { event: "message.status", eventId: wamid });
    const status = await eventByKey(`message.status:${wamid}:delivered`);
    await processEvent(status!.id);
    assert.equal((await eventByKey(`message.status:${wamid}:delivered`))!.status, "ignored");

    const res = await deliver({ event: "message.sent", data: { message: { id: providerId, provider_id: wamid } } }, { event: "message.sent", eventId: providerId });
    assert.equal(res.res.status, 200);
    const sent = await eventByKey(`message.sent:${providerId}`);
    await processEvent(sent!.id);
    assert.equal((await eventByKey(`message.sent:${providerId}`))!.status, "processed");
    assert.equal((await recipient()).wamid, wamid);

    assert.equal((await eventByKey(`message.status:${wamid}:delivered`))!.status, "received", "status diantrikan ulang");
    await processEvent(status!.id);
    assert.equal((await recipient()).status, "delivered");
  });

  it("message.sent untuk pesan yang tidak dikenal → ignored", async () => {
    const unknown = `msg_asing_${crypto.randomUUID().slice(0, 8)}`;
    await deliver({ event: "message.sent", data: { message: { id: unknown, provider_id: `wamid.asing.${unknown}` } } }, { event: "message.sent", eventId: unknown });
    const ev = await eventByKey(`message.sent:${unknown}`);
    await processEvent(ev!.id);
    assert.equal((await eventByKey(`message.sent:${unknown}`))!.status, "ignored");
  });

  it("balasan Kontak dalam masa atribusi → replied_at dan Percakapan diatribusikan ke Kampanye", async () => {
    const reply = `wamid.uji.reply.${crypto.randomUUID()}`;
    await deliver(textEvent(digits(phone), reply, "Info biayanya berapa?", pnid), { eventId: reply });
    const ev = await eventByKey(`message.received:${reply}`);
    const summary = await processEvent(ev!.id);
    const after = await eventByKey(`message.received:${reply}`);
    assert.equal(after!.status, "processed", `${JSON.stringify(summary)} ${after!.error}`);
    assert.ok((await recipient()).replied_at, "replied_at terisi");
    const { data: conv } = await adminClient().schema("pesan").from("conversations").select("attributed_campaign_id").eq("contact_id", contactId).single();
    assert.equal(conv!.attributed_campaign_id, campaignId);
    const { data: c } = await adminClient().schema("kampanye").from("campaigns").select("stats").eq("id", campaignId).single();
    assert.equal((c!.stats as { replied: number }).replied, 1);
  });
});
