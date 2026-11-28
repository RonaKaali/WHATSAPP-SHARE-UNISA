/**
 * Hanya mengizinkan path internal ("/..."), agar parameter `next` tidak bisa dipakai
 * untuk mengarahkan pengguna ke situs lain (open redirect).
 */
export function safeRedirectPath(candidate: string | null | undefined, fallback: string): string {
  if (!candidate) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return fallback;
  }
  if (!candidate.startsWith("/") || !decoded.startsWith("/")) return fallback;
  if (decoded.startsWith("//") || decoded.includes("\\")) return fallback;
  return candidate;
}
