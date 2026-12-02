"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth/current-user";
import { createUserErrorMessage, deleteUserErrorMessage, parseNewUser, parsePassword, passwordErrorMessage, profileUpdateErrorMessage, type Role } from "@/domain/users";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

export type CreateUserState = { result: ActionResult | null; submitted?: { name: string; email: string; role: string } };

/** Admin membuat akun langsung dengan password awal (tanpa email undangan). */
export async function createUser(_prev: CreateUserState, formData: FormData): Promise<CreateUserState> {
  await requireAdmin();
  const submitted = { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? ""), role: String(formData.get("role") ?? "cs") };
  const parsed = parseNewUser({ ...submitted, password: formData.get("password") });
  if (!parsed.ok) return { result: { ok: false, error: parsed.error }, submitted };
  const { name, email, role, password } = parsed.value;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  if (error || !data.user) return { result: { ok: false, error: createUserErrorMessage(error?.code) }, submitted };

  if (role === "admin") {
    // Lewat klien Admin yang login, agar aturan database & audit log mencatat pelakunya.
    const supabase = await createClient();
    const { error: roleError } = await supabase.schema("pengguna").from("profiles").update({ role: "admin" }).eq("id", data.user.id);
    if (roleError) {
      revalidatePath("/admin/users");
      return { result: { ok: false, error: `Akun dibuat, tetapi peran Admin gagal diberikan: ${profileUpdateErrorMessage(roleError.message)}` } };
    }
  }

  revalidatePath("/admin/users");
  return { result: { ok: true, message: `Akun ${email} dibuat. Berikan password awalnya kepada pengguna; ia bisa langsung masuk.` } };
}

/** Admin mengganti password akun mana pun (termasuk akunnya sendiri). */
export async function setPassword(userId: string, password: string): Promise<ActionResult> {
  const me = await requireAdmin();
  const parsed = parsePassword(password);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { password: parsed.value });
  if (error) return { ok: false, error: passwordErrorMessage(error.code) };
  await admin.schema("sistem").from("audit_log").insert({ actor_id: me.id, action: "password_set", entity_type: "profile", entity_id: userId, note: "" });
  return { ok: true, message: "Password diubah. Berikan password baru kepada pemilik akun." };
}

/** Admin menghapus akun lain secara permanen. Riwayat pesan dan Kontak tetap ada tanpa nama pelakunya. */
export async function deleteUser(userId: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (userId === me.id) return { ok: false, error: "Anda tidak bisa menghapus akun Anda sendiri." };
  const admin = createAdminClient();
  const { data: target } = await admin.schema("pengguna").from("profiles").select("role, is_active").eq("id", userId).maybeSingle();
  if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };
  if (target.role === "admin" && target.is_active) {
    const { count } = await admin.schema("pengguna").from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true).neq("id", userId);
    if (!count) return { ok: false, error: "Harus ada minimal satu Admin aktif." };
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: deleteUserErrorMessage(error.message) };
  await admin.schema("sistem").from("audit_log").insert({ actor_id: me.id, action: "deleted", entity_type: "profile", entity_id: userId, note: target.role });
  revalidatePath("/admin/users");
  return { ok: true, message: "Akun dihapus." };
}

async function updateProfile(userId: string, changes: { role?: Role; is_active?: boolean }): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.schema("pengguna").from("profiles").update(changes).eq("id", userId).select("id");
  if (error) return { ok: false, error: profileUpdateErrorMessage(error.message) };
  if (!data || data.length === 0) return { ok: false, error: "Pengguna tidak ditemukan." };
  revalidatePath("/admin/users");
  return { ok: true, message: "Perubahan disimpan." };
}

export async function changeRole(userId: string, role: Role): Promise<ActionResult> {
  if (role !== "admin" && role !== "cs") return { ok: false, error: "Peran tidak valid." };
  return updateProfile(userId, { role });
}

export async function setActive(userId: string, isActive: boolean): Promise<ActionResult> {
  return updateProfile(userId, { is_active: isActive });
}
