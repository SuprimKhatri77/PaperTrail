/** Asks the server whether this browser is signed in as an admin (false on any failure). */
export async function fetchIsAdmin(): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/me", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) return false;
    const body: { admin?: unknown } = await response.json();
    return body.admin === true;
  } catch {
    return false;
  }
}

/** The query key the palette caches the answer under. */
export const adminQueryKey = ["admin-me"] as const;
