/**
 * Where to go after signing in. Only admin paths on this site are allowed,
 * so a crafted ?next= cannot send someone to another origin or page.
 */
export function safeAdminPath(next: string | null | undefined, fallback = "/admin") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  try {
    const url = new URL(next, "http://local");
    const isAdmin = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
    if (url.origin !== "http://local" || !isAdmin) return fallback;
    return url.pathname + url.search;
  } catch {
    return fallback;
  }
}
