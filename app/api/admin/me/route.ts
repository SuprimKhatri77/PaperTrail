import { getAdminSession } from "@/lib/auth/session";

/**
 * Whether this browser is signed in as an admin: { admin: boolean }. The
 * public site asks only when someone uses the admin shortcut (G then A) or
 * opens the command palette, so it can offer the way into the admin.
 * Always 200, so a visitor's browser console shows no error.
 */
export async function GET() {
  const session = await getAdminSession();
  return Response.json({ admin: Boolean(session) }, { headers: { "Cache-Control": "no-store" } });
}
