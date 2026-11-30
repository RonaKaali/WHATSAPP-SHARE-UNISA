import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Klien database untuk sistem (webhook & job runner) memakai secret key: melewati RLS.
 * Hanya dipakai di route API sistem, tidak pernah atas nama pengguna yang login.
 */
export type SystemDb = SupabaseClient<Database>;
