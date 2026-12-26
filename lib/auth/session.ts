import "server-only";

import { and, desc, eq, gt, sql } from "drizzle-orm";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/lib/db";
import { session as sessionTable } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { isAllowedAdminEmail } from "./allowlist";
import { auth } from "./server";

/**
 * The current session, read once per request. `io()` first: Better Auth
 * reads the clock (session expiry), which must happen at request time, not
 * in a prerender or navigation prefetch (Next's instant-navigation check).
 */
export const getSession = cache(async () => {
  await io();
  return auth.api.getSession({ headers: await headers() });
});

/**
 * Data access gate for admin pages and actions. The allowlist (and two-step
 * sign-in) is checked on every request, so removing an email from
 * ADMIN_EMAILS revokes access immediately, even for existing sessions.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/admin/sign-in");
  if (!isAdmin(session)) redirect("/admin/sign-in?error=not-allowed");
  return session;
}

/** Like requireAdmin, for places that must not redirect (route handlers). */
export async function getAdminSession() {
  const session = await getSession();
  if (!session || !isAdmin(session)) return null;
  return session;
}

/**
 * An allowlisted email, with two-step sign-in on. It can't be turned off from the site (lib/auth/server.ts), so an
 * account with it off was changed in the database: it gets no admin access until it's on again.
 */
function isAdmin(session: NonNullable<Awaited<ReturnType<typeof getSession>>>) {
  return isAllowedAdminEmail(session.user.email, env.ADMIN_EMAILS) && session.user.twoFactorEnabled !== false;
}

/**
 * A user's signed-in devices (sessions not yet expired), newest activity
 * first. Read here rather than with Better Auth's listSessions, which refuses
 * once the current sign-in is more than a day old (its "fresh session" rule,
 * meant for risky changes; seeing and ending your own sessions isn't one).
 * Tokens are returned for revoking only and must not reach the browser.
 */
export async function listUserSessions(userId: string) {
  return db
    .select({
      id: sessionTable.id,
      token: sessionTable.token,
      userAgent: sessionTable.userAgent,
      ipAddress: sessionTable.ipAddress,
      updatedAt: sessionTable.updatedAt,
    })
    .from(sessionTable)
    .where(and(eq(sessionTable.userId, userId), gt(sessionTable.expiresAt, sql`now()`)))
    .orderBy(desc(sessionTable.updatedAt));
}
