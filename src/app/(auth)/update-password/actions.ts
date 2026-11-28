"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { validateNewPassword } from "@/domain/password";

export type UpdatePasswordState = { error: string | null };

export async function updatePassword(_prev: UpdatePasswordState, formData: FormData): Promise<UpdatePasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  const problem = validateNewPassword(password, confirmation);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Password gagal diubah. Minta tautan reset baru lalu coba lagi." };
  await supabase.auth.signOut();
  redirect("/login?pesan=password-diubah");
}
