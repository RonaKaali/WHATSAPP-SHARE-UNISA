import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { SystemDb } from "@/server/system-db";
import type { Database, Json } from "@/lib/supabase/database.types";
import { jobBackoffSeconds } from "@/domain/kirim-events";

export type Job = Database["sistem"]["Tables"]["jobs"]["Row"];
/**
 * Handler boleh meminta dijalankan lagi nanti tanpa dihitung sebagai percobaan gagal (mis. Kampanye panjang
 * yang dikirim per batch): kembalikan `{ againInSeconds }`, opsional dengan payload baru.
 */
export type JobResult = { againInSeconds: number; payload?: Json };
export type JobHandler = (job: Job, ctx: { db: SystemDb; clock: Clock }) => Promise<void | JobResult>;

/** Dilempar handler agar job diulang setelah jeda tertentu (mis. Retry-After dari Kirimdev). */
export class RetryLater extends Error {
  constructor(
    message: string,
    readonly seconds: number,
  ) {
    super(message);
  }
}

export type RunSummary = { done: number; retried: number; failed: number; released: number; continued: number; stoppedBy: "empty" | "deadline" | "paused" };

/** Batas kerja per pemicuan (ADR 0003): di bawah batas fungsi Vercel 60 detik. */
export const RUNNER_BUDGET_MS = 50_000;
const LOCK_SECONDS = 120;
const BATCH_SIZE = 5;

function errorText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 1000);
}

/**
 * Mengambil dan menjalankan job sampai antrian kosong atau batas waktu tercapai. Job yang sudah diambil
 * tetapi belum sempat dijalankan dikembalikan ke antrian. Job gagal diulang dengan jeda bertahap
 * sampai `max_attempts`, lalu ditandai `failed`.
 */
export async function runJobs(deps: {
  db: SystemDb;
  clock: Clock;
  handlers: Record<string, JobHandler>;
  budgetMs?: number;
  /** Batasi ke tipe job tertentu (produksi: tipe yang dikenal; test: tipe uji). */
  types?: string[];
  /** Dicek sebelum setiap pengambilan job; true → berhenti (runner produksi dijeda selama test database). */
  shouldPause?: () => Promise<boolean>;
}): Promise<RunSummary> {
  const { db, clock, handlers } = deps;
  const budget = deps.budgetMs ?? RUNNER_BUDGET_MS;
  const started = clock.now().getTime();
  const outOfTime = () => clock.now().getTime() - started >= budget;
  const summary: RunSummary = { done: 0, retried: 0, failed: 0, released: 0, continued: 0, stoppedBy: "empty" };

  const { data: beat } = await db.schema("sistem").from("runner_heartbeats").insert({ started_at: clock.now().toISOString() }).select("id").single();

  try {
    while (true) {
      if (outOfTime()) {
        summary.stoppedBy = "deadline";
        break;
      }
      if (deps.shouldPause && (await deps.shouldPause())) {
        summary.stoppedBy = "paused";
        break;
      }
      const { data: jobs, error } = await db.schema("sistem").rpc("claim_jobs", {
        p_limit: BATCH_SIZE,
        p_lock_seconds: LOCK_SECONDS,
        p_now: clock.now().toISOString(),
        ...(deps.types ? { p_types: deps.types } : {}),
      });
      if (error) throw new Error(`claim_jobs gagal: ${error.message}`);
      if (jobs.length === 0) break;

      for (const job of jobs) {
        if (outOfTime()) {
          // Belum dijalankan: kembalikan tanpa menghitung sebagai percobaan.
          await db.schema("sistem").from("jobs").update({ status: "pending", locked_until: null, attempts: job.attempts - 1 }).eq("id", job.id);
          summary.released++;
          summary.stoppedBy = "deadline";
          continue;
        }
        try {
          const handler = handlers[job.type];
          if (!handler) throw new Error(`Tipe job tidak dikenal: ${job.type}`);
          const result = await handler(job, { db, clock });
          if (result && typeof result.againInSeconds === "number") {
            const runAt = new Date(clock.now().getTime() + Math.max(result.againInSeconds, 0) * 1000).toISOString();
            await db
              .schema("sistem").from("jobs")
              .update({
                status: "pending",
                locked_until: null,
                last_error: null,
                run_at: runAt,
                attempts: job.attempts - 1,
                ...(result.payload !== undefined ? { payload: result.payload } : {}),
              })
              .eq("id", job.id);
            summary.continued++;
            continue;
          }
          await db.schema("sistem").from("jobs").update({ status: "done", locked_until: null, last_error: null }).eq("id", job.id);
          summary.done++;
        } catch (e) {
          const exhausted = job.attempts >= job.max_attempts;
          const delaySeconds = e instanceof RetryLater ? Math.max(e.seconds, 1) : jobBackoffSeconds(job.attempts);
          const runAt = new Date(clock.now().getTime() + delaySeconds * 1000).toISOString();
          await db
            .schema("sistem").from("jobs")
            .update(exhausted ? { status: "failed", locked_until: null, last_error: errorText(e) } : { status: "pending", locked_until: null, run_at: runAt, last_error: errorText(e) })
            .eq("id", job.id);
          if (exhausted) summary.failed++;
          else summary.retried++;
        }
      }
      if (summary.stoppedBy === "deadline") break;
    }
  } finally {
    if (beat) {
      await db
        .schema("sistem").from("runner_heartbeats")
        .update({ finished_at: clock.now().toISOString(), jobs_done: summary.done })
        .eq("id", beat.id);
    }
  }
  return summary;
}
