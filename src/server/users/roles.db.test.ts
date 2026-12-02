import { afterAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import { TEST_EMAIL_DOMAIN, adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient } from "@/test/db";

async function profile(id: string) {
  const { data } = await adminClient().schema("pengguna").from("profiles").select("role, is_active, email").eq("id", id).single();
  return data;
}

describe.skipIf(!hasTestDb)("aturan peran & status pengguna", () => {
  afterAll(deleteTestUsers);

  it("email pengguna tersimpan di profil saat terdaftar", async () => {
    const user = await createTestUser({ label: "email-profil" });
    assert.equal((await profile(user.id))?.email, user.email);
  });

  it("Admin bisa menaikkan Staf CS menjadi Admin dan menonaktifkan Staf CS lain", async () => {
    const admin = await createTestUser({ label: "admin-ubah", role: "admin" });
    const cs1 = await createTestUser({ label: "cs-naik-peran" });
    const cs2 = await createTestUser({ label: "cs-dinonaktifkan" });
    const client = await signedInClient(admin);
    assert.equal((await client.schema("pengguna").from("profiles").update({ role: "admin" }).eq("id", cs1.id)).error, null);
    assert.equal((await client.schema("pengguna").from("profiles").update({ is_active: false }).eq("id", cs2.id)).error, null);
    assert.equal((await profile(cs1.id))?.role, "admin");
    assert.equal((await profile(cs2.id))?.is_active, false);
  });

  it("Admin tidak bisa menonaktifkan dirinya sendiri", async () => {
    const admin = await createTestUser({ label: "admin-diri-nonaktif", role: "admin" });
    await createTestUser({ label: "admin-cadangan-1", role: "admin" });
    const client = await signedInClient(admin);
    const { error } = await client.schema("pengguna").from("profiles").update({ is_active: false }).eq("id", admin.id);
    assert.match(error?.message ?? "", /akun Anda sendiri/);
    assert.equal((await profile(admin.id))?.is_active, true);
  });

  it("Admin tidak bisa menurunkan perannya sendiri", async () => {
    const admin = await createTestUser({ label: "admin-diri-turun", role: "admin" });
    await createTestUser({ label: "admin-cadangan-2", role: "admin" });
    const client = await signedInClient(admin);
    const { error } = await client.schema("pengguna").from("profiles").update({ role: "cs" }).eq("id", admin.id);
    assert.match(error?.message ?? "", /akun Anda sendiri/);
    assert.equal((await profile(admin.id))?.role, "admin");
  });

  it("perubahan yang membuat Admin aktif habis ditolak, bahkan lewat service role", async (ctx) => {
    const service = adminClient();
    // Skenario ini butuh hanya satu Admin aktif, jadi Admin lain harus dinonaktifkan sementara. Akun nyata
    // TIDAK BOLEH ikut dinonaktifkan (pemiliknya bisa keluar dari aplikasi, atau terkunci bila test berhenti
    // di tengah). Selama test memakai database produksi, skenario ini dilewati bila ada Admin nyata.
    const { data: realAdmins } = await service
      .schema("pengguna").from("profiles").select("id").eq("role", "admin").eq("is_active", true).not("email", "like", `%@${TEST_EMAIL_DOMAIN}`);
    if ((realAdmins ?? []).length > 0) {
      ctx.skip("Ada Admin nyata di database ini; jalankan di project Supabase khusus test.");
      return;
    }
    const lastAdmin = await createTestUser({ label: "admin-terakhir", role: "admin" });
    const { data: others } = await service
      .schema("pengguna").from("profiles").select("id").eq("role", "admin").eq("is_active", true).neq("id", lastAdmin.id);
    const otherIds = (others ?? []).map((r) => r.id);
    try {
      if (otherIds.length > 0) {
        const { error } = await service.schema("pengguna").from("profiles").update({ is_active: false }).in("id", otherIds);
        assert.equal(error, null);
      }
      const deactivate = await service.schema("pengguna").from("profiles").update({ is_active: false }).eq("id", lastAdmin.id);
      assert.match(deactivate.error?.message ?? "", /minimal satu Admin aktif/);
      const demote = await service.schema("pengguna").from("profiles").update({ role: "cs" }).eq("id", lastAdmin.id);
      assert.match(demote.error?.message ?? "", /minimal satu Admin aktif/);
      assert.deepEqual((await profile(lastAdmin.id)) && { role: (await profile(lastAdmin.id))!.role, is_active: (await profile(lastAdmin.id))!.is_active }, { role: "admin", is_active: true });
    } finally {
      if (otherIds.length > 0) await service.schema("pengguna").from("profiles").update({ is_active: true }).in("id", otherIds);
    }
  });

  it("Staf CS tidak bisa mengubah profil pengguna lain", async () => {
    const cs = await createTestUser({ label: "cs-ubah-lain" });
    const other = await createTestUser({ label: "cs-korban" });
    const client = await signedInClient(cs);
    await client.schema("pengguna").from("profiles").update({ is_active: false, name: "diretas" }).eq("id", other.id);
    const p = await adminClient().schema("pengguna").from("profiles").select("is_active, name").eq("id", other.id).single();
    assert.deepEqual(p.data, { is_active: true, name: "cs-korban" });
  });

  it("perubahan peran & status tercatat di audit log beserta pelakunya, dan hanya Admin yang bisa membacanya", async () => {
    const admin = await createTestUser({ label: "admin-audit", role: "admin" });
    const cs = await createTestUser({ label: "cs-diaudit" });
    const client = await signedInClient(admin);
    await client.schema("pengguna").from("profiles").update({ role: "admin" }).eq("id", cs.id);
    const { data: rows } = await client.schema("sistem").from("audit_log").select("actor_id, action, entity_id").eq("entity_id", cs.id);
    assert.deepEqual(rows, [{ actor_id: admin.id, action: "role_changed", entity_id: cs.id }]);

    const csClient = await signedInClient(await createTestUser({ label: "cs-baca-audit" }));
    const { data: hidden } = await csClient.schema("sistem").from("audit_log").select("id");
    assert.deepEqual(hidden, []);
  });

  it("akun dibuat langsung dengan password (tanpa undangan) bisa langsung masuk", async () => {
    const service = adminClient();
    const email = `langsung-${Date.now()}@${TEST_EMAIL_DOMAIN}`;
    const { data, error } = await service.auth.admin.createUser({ email, password: "rahasia-awal-123", email_confirm: true, user_metadata: { name: "Akun Langsung" } });
    assert.equal(error, null);
    assert.equal((await profile(data.user!.id))?.email, email);
    const login = await signedInClient({ id: data.user!.id, email, password: "rahasia-awal-123" });
    const { data: me } = await login.auth.getUser();
    assert.equal(me.user?.email, email);
  });

  it("akun Staf CS bisa dihapus permanen; profilnya ikut terhapus", async () => {
    const cs = await createTestUser({ label: "cs-dihapus" });
    const { error } = await adminClient().auth.admin.deleteUser(cs.id);
    assert.equal(error, null);
    assert.equal(await profile(cs.id), null);
  });

  it("menghapus Admin aktif terakhir ditolak database", async (ctx) => {
    const service = adminClient();
    const { data: realAdmins } = await service
      .schema("pengguna").from("profiles").select("id").eq("role", "admin").eq("is_active", true).not("email", "like", `%@${TEST_EMAIL_DOMAIN}`);
    if ((realAdmins ?? []).length > 0) {
      ctx.skip("Ada Admin nyata di database ini; jalankan di project Supabase khusus test.");
      return;
    }
    const lastAdmin = await createTestUser({ label: "admin-terakhir-hapus", role: "admin" });
    const { data: others } = await service.schema("pengguna").from("profiles").select("id").eq("role", "admin").eq("is_active", true).neq("id", lastAdmin.id);
    const otherIds = (others ?? []).map((r) => r.id);
    try {
      if (otherIds.length > 0) await service.schema("pengguna").from("profiles").update({ is_active: false }).in("id", otherIds);
      const { error } = await service.schema("pengguna").from("profiles").delete().eq("id", lastAdmin.id);
      assert.match(error?.message ?? "", /minimal satu Admin aktif/);
      assert.equal((await profile(lastAdmin.id))?.role, "admin");
    } finally {
      if (otherIds.length > 0) await service.schema("pengguna").from("profiles").update({ is_active: true }).in("id", otherIds);
    }
  });

  it("Admin aktif boleh dihapus selama masih ada Admin aktif lain", async () => {
    await createTestUser({ label: "admin-tetap", role: "admin" });
    const leaving = await createTestUser({ label: "admin-dihapus", role: "admin" });
    const { error } = await adminClient().auth.admin.deleteUser(leaving.id);
    assert.equal(error, null);
    assert.equal(await profile(leaving.id), null);
  });
});
