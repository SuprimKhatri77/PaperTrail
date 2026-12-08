"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { requireAdmin } from "@/lib/auth/session";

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

  const requestHeaders = await headers();
  const sessions = await auth.api.listSessions({ headers: requestHeaders });
  const target = sessions.find((session) => session.id === id.data);
  if (!target) return { ok: false, error: "That session has already ended." };

  await auth.api.revokeSession({ headers: requestHeaders, body: { token: target.token } });
  refresh();
  return { ok: true };
}

export async function revokeOtherSessions(): Promise<ActionResult> {
  await requireAdmin();
  await auth.api.revokeOtherSessions({ headers: await headers() });
  refresh();
  return { ok: true };
}
