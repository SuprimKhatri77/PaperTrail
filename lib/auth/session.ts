import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { env } from "@/lib/env";
import { isAllowedAdminEmail } from "./allowlist";
import { auth } from "./server";

/** The current session, read once per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/**
 * Data access gate for admin pages and actions. The allowlist is checked on
 * every request, so removing an email from ADMIN_EMAILS revokes access
 * immediately, even for existing sessions.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/admin/sign-in");
  if (!isAllowedAdminEmail(session.user.email, env.ADMIN_EMAILS)) {
    redirect("/admin/sign-in?error=not-allowed");
  }
  return session;
}

/** Like requireAdmin, for places that must not redirect (route handlers). */
export async function getAdminSession() {
  const session = await getSession();
  if (!session || !isAllowedAdminEmail(session.user.email, env.ADMIN_EMAILS)) {
    return null;
  }
  return session;
}
