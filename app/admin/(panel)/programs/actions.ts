"use server";

import { eq, max } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { programInput } from "@/lib/catalog/schemas";
import { termLabel } from "@/lib/catalog/terms";
import { db } from "@/lib/db";
import { programs, subjects } from "@/lib/db/schema";

export const createProgram = adminAction(programInput, async (input) => {
  const [row] = await db.insert(programs).values(input).returning({ id: programs.id });
  return { id: row.id };
});

// The university can't change, so it is not part of the update input.
export const updateProgram = adminAction(
  programInput.omit({ universityId: true }).extend({ id: z.uuid() }),
  async ({ id, ...input }) => {
    const [{ highest }] = await db
      .select({ highest: max(subjects.term) })
      .from(subjects)
      .where(eq(subjects.programId, id));
    if (highest !== null && highest > input.termCount) {
      const message = `Subjects exist in ${termLabel(input.termSystem, highest)}; move or delete them first.`;
      throw new ActionError(message, { termCount: message });
    }

    const [row] = await db.update(programs).set(input).where(eq(programs.id, id)).returning({ id: programs.id });
    if (!row) throw new ActionError("This program no longer exists.");
    return { id: row.id };
  },
);

export const deleteProgram = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(programs).where(eq(programs.id, id)).returning({ id: programs.id });
  if (!row) throw new ActionError("This program was already deleted.");
  return null;
});
