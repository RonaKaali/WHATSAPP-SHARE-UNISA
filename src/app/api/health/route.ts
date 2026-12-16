import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { runnerState } from "@/domain/health";

export const runtime = "nodejs";

/**
 * Health check untuk pemantau uptime (Vercel/VPS). Tanpa login, hanya status, tanpa detail internal.
 * 200 bila database terjangkau dan job runner berdetak; 503 bila tidak.
 */
const CACHE_MS = 10_000;
let cached: { at: number; body: unknown; status: number } | null = null;

export async function GET() {
  const now = systemClock.now();
  // Cache 10 detik per instance: banjir permintaan tidak berubah jadi banjir query ke database.
  if (cached && now.getTime() - cached.at < CACHE_MS) return respond(cached.body, cached.status);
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
  const body = { status: ok ? "ok" : "degraded", database: database ? "ok" : "down", runner, checkedAt: now.toISOString() };
  const status = ok ? 200 : 503;
  cached = { at: now.getTime(), body, status };
  return respond(body, status);
}

function respond(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
