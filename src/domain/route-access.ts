/** Route yang bisa dibuka tanpa sesi login (persis atau sebagai awalan segmen). */
const PUBLIC_PAGE_ROUTES = ["/login", "/reset-password", "/auth"] as const;

function pathnameOf(path: string): string {
  const queryStart = path.search(/[?#]/);
  return queryStart === -1 ? path : path.slice(0, queryStart);
}

function matchesSegment(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

/** Route API (`/api/...`) memeriksa otorisasinya sendiri, bukan lewat sesi login. */
export function isApiRoute(path: string): boolean {
  return matchesSegment(pathnameOf(path), "/api");
}

export function requiresSession(path: string): boolean {
  const pathname = pathnameOf(path);
  if (isApiRoute(pathname)) return false;
  return !PUBLIC_PAGE_ROUTES.some((route) => matchesSegment(pathname, route));
}
