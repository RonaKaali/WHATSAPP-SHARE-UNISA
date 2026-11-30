import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Klien dengan secret key Supabase: melewati RLS. Hanya untuk operasi Auth admin
 * (mengundang pengguna). Jangan dipakai untuk membaca data atas nama pengguna.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY belum diatur. Lihat .env.example.");
  return createClient<Database>(publicEnv.supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
