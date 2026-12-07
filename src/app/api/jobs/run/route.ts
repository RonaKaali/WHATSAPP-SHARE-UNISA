import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { runJobs } from "@/server/jobs/runner";
import { JOB_HANDLERS } from "@/server/jobs/handlers";
import { isAuthorizedRunner } from "@/server/jobs/auth";

export const runtime = "nodejs";
// Runner bekerja paling lama 50 detik (RUNNER_BUDGET_MS).
export const maxDuration = 60;

/** Dipicu Supabase Cron tiap 10 detik (lihat docs/setup-kirimdev.md). */
export async function POST(request: Request) {
  if (!isAuthorizedRunner(request.headers.get("authorization"), process.env.JOB_RUNNER_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  // Setup test database menjeda runner produksi sementara (lihat migrasi 0028).
  const isPaused = async () => {
    const { data } = await db.schema("sistem").from("ai_settings").select("runner_paused_until").maybeSingle();
    return Boolean(data?.runner_paused_until && new Date(data.runner_paused_until) > systemClock.now());
  };
  if (await isPaused()) return Response.json({ paused: true });
  // Hanya jenis job yang dikenal aplikasi; job lain (mis. job uji di database bersama) dibiarkan.
  const summary = await runJobs({ db, clock: systemClock, handlers: JOB_HANDLERS, types: Object.keys(JOB_HANDLERS), shouldPause: isPaused });
  return Response.json(summary);
}
