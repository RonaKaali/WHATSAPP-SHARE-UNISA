import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, anonClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, type TestUser } from "@/test/db";
import { FakeClock, FakeKirimdev } from "@/test/fakes";
import type { RemoteTemplate } from "@/server/adapters/kirimdev";
import type { SystemDb } from "@/server/system-db";
import { syncTemplates } from "./sync";

/** Fase 6: sinkron Template dari Kirimdev ke tabel templates, lewat pintu masuk syncTemplates. */
const PNID = `uji-pnid-tpl-${crypto.randomUUID().slice(0, 6)}`;
let accountId: string;
let cs: TestUser;
let csDb: SupabaseClient;
const clock = new FakeClock("2026-11-30T08:00:00Z");
const db = () => adminClient() as unknown as SystemDb;

const tpl = (name: string, status = "approved", body = "Halo {{1}}, pendaftaran {{2}} dibuka.", category = "MARKETING"): RemoteTemplate => ({
  name,
  language: "id",
  category,
  status,
  components: [{ type: "BODY", text: body }],
});

async function stored() {
  const { data } = await adminClient()
    .schema("pesan").from("templates")
    .select("name, status, category, variable_count, available, body_text, synced_at")
    .eq("whatsapp_account_id", accountId)
    .order("name");
  return data ?? [];
}

function sync(kirimdev: FakeKirimdev) {
  return syncTemplates({ db: db(), kirimdev, clock, accountIds: [accountId] });
}

describe.skipIf(!hasTestDb)("Sinkron Template", () => {
  beforeAll(async () => {
    const { data } = await adminClient().schema("pesan").from("whatsapp_accounts").insert({ phone_number_id: PNID, name: "Uji Template" }).select("id").single();
    accountId = data!.id;
    cs = await createTestUser({ label: "cs-template" });
    csDb = await signedInClient(cs);
  });

  afterAll(async () => {
    await adminClient().schema("pesan").from("templates").delete().eq("whatsapp_account_id", accountId);
    await adminClient().schema("pesan").from("whatsapp_accounts").delete().eq("id", accountId);
    await deleteTestUsers();
  });

  it("sinkron pertama menyimpan semua Template; hanya yang disetujui tersedia; variabel dihitung", async () => {
    const kirimdev = new FakeKirimdev();
    kirimdev.templates = [tpl("pmb_gelombang_2"), tpl("info_daftar_ulang", "approved", "Selamat bergabung di UNISA.", "UTILITY"), tpl("promo_beasiswa", "pending")];
    const result = await sync(kirimdev);
    assert.deepEqual(result, { ok: true, added: 3, changed: 0, unavailable: 0, accounts: 1 });
    assert.deepEqual(kirimdev.listCalls, [PNID]);
    const rows = await stored();
    assert.deepEqual(
      rows.map((r) => [r.name, r.available, r.variable_count]),
      [
        ["info_daftar_ulang", true, 0],
        ["pmb_gelombang_2", true, 2],
        ["promo_beasiswa", false, 2],
      ],
    );
    assert.equal(new Date(rows[0]!.synced_at).toISOString(), "2026-11-30T08:00:00.000Z");
  });

  it("Template berubah, hilang, atau berhenti disetujui → dihitung dan tidak tersedia", async () => {
    clock.advanceSeconds(3600);
    const kirimdev = new FakeKirimdev();
    kirimdev.templates = [tpl("pmb_gelombang_2", "approved", "Halo {{1}}! Gelombang {{2}} dibuka {{3}}."), tpl("promo_beasiswa", "approved")];
    const result = await sync(kirimdev);
    // pmb berubah isi, promo kini disetujui (berubah), info_daftar_ulang hilang (tidak tersedia).
    assert.deepEqual(result, { ok: true, added: 0, changed: 2, unavailable: 1, accounts: 1 });
    const rows = await stored();
    const byName = new Map(rows.map((r) => [r.name, r]));
    assert.equal(byName.get("info_daftar_ulang")!.available, false, "Template yang hilang tetap disimpan, tapi tidak tersedia");
    assert.equal(byName.get("pmb_gelombang_2")!.variable_count, 3);
    assert.equal(byName.get("promo_beasiswa")!.available, true);
  });

  it("sinkron gagal (API key salah) → pesan error, data lama tetap", async () => {
    const before = await stored();
    const kirimdev = new FakeKirimdev();
    kirimdev.templatesFailure = { ok: false, code: "invalid_api_key", message: "Invalid API key", status: 401 };
    const result = await sync(kirimdev);
    assert.equal(result.ok, false);
    assert.match(!result.ok ? result.message : "", /API key Kirimdev ditolak/);
    assert.deepEqual(await stored(), before);
  });

  it("dibatasi Kirimdev (429) → hasil membawa waktu tunggu Retry-After", async () => {
    const kirimdev = new FakeKirimdev();
    kirimdev.templatesFailure = { ok: false, code: "rate_limit_exceeded", message: "slow", status: 429, retryAfterSeconds: 42 };
    const result = await sync(kirimdev);
    assert.equal(!result.ok && result.retryAfterSeconds, 42);
  });

  it("Staf CS dan pengguna aktif bisa membaca Template, tetapi tidak mengubahnya; tanpa login tidak bisa membaca", async () => {
    const { data } = await csDb.schema("pesan").from("templates").select("name").eq("whatsapp_account_id", accountId);
    assert.equal(data!.length, 3);
    await csDb.schema("pesan").from("templates").update({ available: true }).eq("whatsapp_account_id", accountId);
    assert.equal((await stored()).find((r) => r.name === "info_daftar_ulang")!.available, false);
    const rpc = await csDb.schema("pesan").rpc("apply_template_sync", { p_account_id: accountId, p_templates: [], p_synced_at: new Date().toISOString() });
    assert.notEqual(rpc.error, null);
    assert.deepEqual((await anonClient().schema("pesan").from("templates").select("id").limit(1)).data ?? [], []);
  });
});
