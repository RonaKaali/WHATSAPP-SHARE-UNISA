import { createHash, timingSafeEqual } from "node:crypto";

/** `Authorization: Bearer <JOB_RUNNER_SECRET>`, dibandingkan constant-time. Tanpa secret terpasang → selalu ditolak. */
export function isAuthorizedRunner(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer ")) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(header.slice("Bearer ".length).trim()), digest(secret));
}
