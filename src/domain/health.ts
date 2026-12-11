import { RUNNER_STALE_MINUTES } from "./dashboard";

export type RunnerState = "ok" | "stale" | "never";

/** Status job runner dari heartbeat terakhir: `never` bila belum pernah jalan, `stale` bila lebih lama dari batas. */
export function runnerState(lastHeartbeatAt: string | null, now: Date): RunnerState {
  if (!lastHeartbeatAt) return "never";
  const minutes = (now.getTime() - new Date(lastHeartbeatAt).getTime()) / 60_000;
  return minutes > RUNNER_STALE_MINUTES ? "stale" : "ok";
}
