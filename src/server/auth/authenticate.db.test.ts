import { afterAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import { authenticate } from "./authenticate";
import { adminClient, anonClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient } from "@/test/db";

describe.skipIf(!hasTestDb)("login email & password", () => {
  afterAll(deleteTestUsers);

  it("profil Staf CS dibuat otomatis saat user terdaftar", async () => {
    const user = await createTestUser({ label: "cs-baru", name: "Siti" });
    const { data } = await adminClient().schema("pengguna").from("profiles").select("name, role, is_active").eq("id", user.id).single();
    assert.deepEqual(data, { name: "Siti", role: "cs", is_active: true });
  });

  it("user baru selalu Staf CS, walau metadata pendaftarannya mengaku admin", async () => {
    const { data } = await adminClient().auth.admin.createUser({
      email: `mengaku-admin-${Date.now()}@test.unisa-wa-hub.invalid`,
      password: `Pw-${crypto.randomUUID()}`,
      email_confirm: true,
      user_metadata: { role: "admin" },
      app_metadata: { role: "admin" },
    });
    const { data: profile } = await adminClient().schema("pengguna").from("profiles").select("role").eq("id", data.user!.id).single();
    assert.equal(profile?.role, "cs");
  });

  it("user aktif dengan password benar berhasil masuk", async () => {
    const user = await createTestUser({ label: "aktif" });
    const result = await authenticate(anonClient(), user.email, user.password);
    assert.deepEqual(result, { ok: true, userId: user.id });
  });

  it("password salah dan email tidak terdaftar memberi alasan yang sama", async () => {
    const user = await createTestUser({ label: "salah-pw" });
    assert.deepEqual(await authenticate(anonClient(), user.email, "bukan-password"), { ok: false, reason: "invalid_credentials" });
    assert.deepEqual(await authenticate(anonClient(), "tidak-ada@test.unisa-wa-hub.invalid", "apa-saja"), { ok: false, reason: "invalid_credentials" });
  });

  it("akun nonaktif ditolak walau password benar, dan sesinya tidak tertinggal", async () => {
    const user = await createTestUser({ label: "nonaktif", isActive: false });
    const client = anonClient();
    assert.deepEqual(await authenticate(client, user.email, user.password), { ok: false, reason: "inactive" });
    const { data } = await client.auth.getSession();
    assert.equal(data.session, null);
  });
});

describe.skipIf(!hasTestDb)("RLS profil", () => {
  afterAll(deleteTestUsers);

  it("Staf CS hanya bisa membaca profilnya sendiri", async () => {
    const cs = await createTestUser({ label: "cs-rls" });
    const other = await createTestUser({ label: "lain-rls" });
    const client = await signedInClient(cs);
    const { data } = await client.schema("pengguna").from("profiles").select("id").in("id", [cs.id, other.id]);
    assert.deepEqual(data?.map((r) => r.id), [cs.id]);
  });

  it("Staf CS tidak bisa menaikkan perannya sendiri menjadi Admin", async () => {
    const cs = await createTestUser({ label: "cs-naik" });
    const client = await signedInClient(cs);
    await client.schema("pengguna").from("profiles").update({ role: "admin" }).eq("id", cs.id);
    const { data } = await adminClient().schema("pengguna").from("profiles").select("role").eq("id", cs.id).single();
    assert.equal(data?.role, "cs");
  });

  it("Admin bisa membaca semua profil", async () => {
    const admin = await createTestUser({ label: "admin-rls", role: "admin" });
    const cs = await createTestUser({ label: "cs-dibaca" });
    const client = await signedInClient(admin);
    const { data } = await client.schema("pengguna").from("profiles").select("id").in("id", [admin.id, cs.id]);
    assert.equal(data?.length, 2);
  });

  it("pengunjung tanpa login tidak bisa membaca profil apa pun", async () => {
    await createTestUser({ label: "tersembunyi" });
    const { data, error } = await anonClient().schema("pengguna").from("profiles").select("id");
    // Tanpa grant untuk anon (migrasi 0015) permintaan ditolak; dengan grant, RLS mengembalikan daftar kosong.
    assert.ok(error || (Array.isArray(data) && data.length === 0));
    assert.ok(!data || data.length === 0);
  });
});
