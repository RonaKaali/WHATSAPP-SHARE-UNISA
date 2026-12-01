"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { requireAdmin } from "@/server/auth/current-user";
import { inviteErrorMessage, parseInvite, profileUpdateErrorMessage, type Role } from "@/domain/users";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

export type InviteState = { result: ActionResult | null };

export async function inviteUser(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requireAdmin();
  const parsed = parseInvite({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.ok) return { result: { ok: false, error: parsed.error } };
  const { name, email, role } = parsed.value;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { name },
    redirectTo: `${publicEnv.appUrl()}/auth/confirm?next=/update-password`,
  });
  if (error || !data.user) {
    return { result: { ok: false, error: inviteErrorMessage(error?.code) } };
  }

  if (role === "admin") {
    // Lewat klien Admin yang login, agar aturan database & audit log mencatat pelakunya.
    const supabase = await createClient();
    const { error: roleError } = await supabase.schema("pengguna").from("profiles").update({ role: "admin" }).eq("id", data.user.id);
    if (roleError) {
      revalidatePath("/admin/users");
      return { result: { ok: false, error: `Undangan terkirim, tetapi peran Admin gagal diberikan: ${profileUpdateErrorMessage(roleError.message)}` } };
    }
  }

  revalidatePath("/admin/users");
  return { result: { ok: true, message: `Undangan terkirim ke ${email}.` } };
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
