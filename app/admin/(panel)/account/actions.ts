"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { eq } from "drizzle-orm";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { auth } from "@/lib/auth/server";
import { listUserSessions, requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { twoFactor } from "@/lib/db/schema";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Session tokens never reach the browser: the client sends a session id,
 * and the token is looked up here among the current user's own sessions.
 */
export async function revokeSession(sessionId: unknown): Promise<ActionResult> {
  const current = await requireAdmin();
  const id = z.uuid().safeParse(sessionId);
  if (!id.success) return { ok: false, error: "That session could not be found." };
  if (id.data === current.session.id) {
    return { ok: false, error: "Use Sign out to end the session you are using now." };
  }

  const sessions = await listUserSessions(current.user.id);
  const target = sessions.find((session) => session.id === id.data);
  if (!target) return { ok: false, error: "That session has already ended." };

  await auth.api.revokeSession({ headers: await headers(), body: { token: target.token } });
  refresh();
  return { ok: true };
}

export async function revokeOtherSessions(): Promise<ActionResult> {
  await requireAdmin();
  await auth.api.revokeOtherSessions({ headers: await headers() });
  refresh();
  return { ok: true };
}

/** Tries at the password when removing the app, a minute (Better Auth's own limits don't cover server actions). */
const removeAppLimit = { window: 60, max: 5 };

/**
 * Removes the authenticator app and its backup codes, after the password: to move to a new phone, or stop using
 * one. Two-step sign-in stays on, with the emailed code. (Better Auth's "disable" would turn it off altogether.)
 */
export async function removeAuthenticator(password: unknown): Promise<ActionResult> {
  const { user } = await requireAdmin();
  const given = z.string().min(1).max(128).safeParse(password);
  if (!given.success) return { ok: false, error: "Enter your password." };

  const { allowed } = await redisRateLimitStorage.consume(`remove-app:${user.id}`, removeAppLimit);
  if (!allowed) return { ok: false, error: "Too many attempts. Wait a minute, then try again." };

  try {
    await auth.api.verifyPassword({ headers: await headers(), body: { password: given.data } });
  } catch {
    return { ok: false, error: "Your password is not correct." };
  }
  await db.delete(twoFactor).where(eq(twoFactor.userId, user.id));
  refresh();
  return { ok: true };
}
