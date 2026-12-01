import type { SupabaseClient } from "@supabase/supabase-js";

export type AuthenticateResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "invalid_credentials" | "inactive" };

/**
 * Login email & password. Pesan gagal untuk email tidak terdaftar dan password salah dibuat sama,
 * agar tidak membocorkan email mana yang terdaftar. Akun nonaktif ditolak walau password benar.
 */
export async function authenticate(
  supabase: SupabaseClient,
  email: string,
  password: string,
): Promise<AuthenticateResult> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return { ok: false, reason: "invalid_credentials" };

  const { data: profile } = await supabase
    .schema("pengguna").from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { ok: false, reason: "inactive" };
  }
  return { ok: true, userId: data.user.id };
}

export const AUTH_ERROR_MESSAGES: Record<Exclude<AuthenticateResult, { ok: true }>["reason"], string> = {
  invalid_credentials: "Email atau password salah.",
  inactive: "Akun Anda dinonaktifkan. Hubungi Admin untuk mengaktifkannya kembali.",
};
