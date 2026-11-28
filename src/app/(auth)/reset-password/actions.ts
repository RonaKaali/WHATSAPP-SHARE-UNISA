"use server";

import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";

export type ResetState = { sent: boolean; error: string | null };

export async function requestPasswordReset(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { sent: false, error: "Isi email akun Anda." };

  const supabase = await createClient();
  // Hasilnya sengaja tidak dibedakan: email terdaftar atau tidak, pesannya sama.
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${publicEnv.appUrl()}/auth/confirm?next=/update-password`,
  });
  return { sent: true, error: null };
}
