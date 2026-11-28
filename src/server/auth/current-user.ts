import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "cs";
export type CurrentUser = { id: string; email: string; name: string; role: Role };

/**
 * Data Access Layer: satu-satunya cara halaman & aksi server mengetahui siapa yang login.
 * Memeriksa ulang profil di setiap request, jadi akun yang dinonaktifkan langsung kehilangan akses.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, role, is_active")
    .eq("id", claims.sub)
    .maybeSingle();

  if (!profile?.is_active) {
    await supabase.auth.signOut();
    redirect("/login?pesan=nonaktif");
  }

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    name: profile.name || (typeof claims.email === "string" ? claims.email : "Pengguna"),
    role: profile.role === "admin" ? "admin" : "cs",
  };
});

/** Hanya Admin aktif. Selain itu diarahkan ke halaman yang boleh diakses semua pengguna. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
