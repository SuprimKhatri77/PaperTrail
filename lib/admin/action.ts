import "server-only";

import { updateTag } from "next/cache";
import type { z } from "zod";

import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/cache";
import { scheduleIndexNow } from "@/lib/seo/indexnow-server";
import { describeDbError } from "./db-errors";

export type ActionResult<T = null> =
  { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

type Context = { userId: string };

/**
 * Builds an admin server action: checks the admin session, validates the
 * input with zod, maps constraint errors to readable messages, and expires
 * the public catalog cache and, in production, tells IndexNow what changed,
 * after a successful write.
 *
 * Use it from a "use server" module:
 *   export const createThing = adminAction(thingInput, async (input) => { ... });
 */
export function adminAction<Schema extends z.ZodType, Result>(
  schema: Schema,
  handler: (input: z.output<Schema>, context: Context) => Promise<Result>,
  options: { invalidate?: boolean } = {},
) {
  return async (raw: z.input<Schema>): Promise<ActionResult<Result>> => {
    const session = await requireAdmin();

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".");
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "Check the highlighted fields.", fieldErrors };
    }

    try {
      const data = await handler(parsed.data, { userId: session.user.id });
      if (options.invalidate !== false) {
        updateTag(CATALOG_TAG);
        scheduleIndexNow();
      }
      return { ok: true, data };
    } catch (error) {
      if (error instanceof ActionError) {
        return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
      }
      const known = describeDbError(error);
      if (known) {
        return {
          ok: false,
          error: known.error,
          fieldErrors: known.field ? { [known.field]: known.error } : undefined,
        };
      }
      throw error;
    }
  };
}

/** Throw inside an action handler to return a message to the form. */
export class ActionError extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "ActionError";
  }
}
