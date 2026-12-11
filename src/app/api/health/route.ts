import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { runnerState } from "@/domain/health";

export const runtime = "nodejs";

/**
 * Health check untuk pemantau uptime (Vercel/VPS). Tanpa login, hanya status, tanpa detail internal.
 * 200 bila database terjangkau dan job runner berdetak; 503 bila tidak.
 */
export async function GET() {
  const now = systemClock.now();
  let database = false;
  let runner = "unknown";
  try {
    const { data, error } = await createAdminClient()
      .schema("sistem")
      .from("runner_heartbeats")
      .select("started_at, finished_at")
      .order("id", { ascending: false })
      .limit(1);
    if (!error) {
      database = true;
      const last = data?.[0];
      runner = runnerState(last ? (last.finished_at ?? last.started_at) : null, now);
    }
  } catch {
    // database tetap false
  }
  const ok = database && runner === "ok";
  return Response.json(
    { status: ok ? "ok" : "degraded", database: database ? "ok" : "down", runner, checkedAt: now.toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
