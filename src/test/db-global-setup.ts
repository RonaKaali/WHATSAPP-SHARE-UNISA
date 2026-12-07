import { loadEnv } from "vite";
import { createClient } from "@supabase/supabase-js";

/** Lama jeda runner produksi; bila test berhenti di tengah jalan, runner berjalan lagi setelah ini. */
const PAUSE_MINUTES = 20;

/**
 * Test database memakai project Supabase yang sama dengan produksi. Selama test berjalan, job runner produksi
 * dijeda (sistem.ai_settings.runner_paused_until) agar tidak mengambil job buatan test, lalu dilanjutkan lagi.
 */
export default async function setup() {
  const env = { ...loadEnv("test", process.cwd(), ""), ...process.env };
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    const message = "Test database dilewati: kredensial project Supabase test belum ada (.env.test.local). Lihat README.";
    if (env.CI) throw new Error(message);
    console.warn(`\n⚠ ${message}\n`);
    return;
  }

  const db = createClient(url, key, { auth: { persistSession: false } });
  const setPause = (until: string | null) => db.schema("sistem").from("ai_settings").update({ runner_paused_until: until }).eq("id", true);
  const { error } = await setPause(new Date(Date.now() + PAUSE_MINUTES * 60_000).toISOString());
  if (error) throw new Error(`Job runner produksi gagal dijeda: ${error.message}`);
  // Beri waktu putaran runner yang sedang berjalan untuk selesai.
  await new Promise((r) => setTimeout(r, 5_000));

  return async () => {
    const { error: resumeError } = await setPause(null);
    if (resumeError) console.warn(`⚠ Job runner produksi gagal dilanjutkan (berjalan lagi otomatis setelah ${PAUSE_MINUTES} menit): ${resumeError.message}`);
  };
}
