"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { universityInput } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { universities } from "@/lib/db/schema";

export const createUniversity = adminAction(universityInput, async (input) => {
  const [row] = await db.insert(universities).values(input).returning({ id: universities.id });
  return { id: row.id };
});

export const updateUniversity = adminAction(
  universityInput.extend({ id: z.uuid() }),
  async ({ id, ...input }) => {
    const [row] = await db
      .update(universities)
      .set(input)
      .where(eq(universities.id, id))
      .returning({ id: universities.id });
    if (!row) throw new ActionError("This university no longer exists.");
    return { id: row.id };
  },
);

export const deleteUniversity = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db
    .delete(universities)
    .where(eq(universities.id, id))
    .returning({ id: universities.id });
  if (!row) throw new ActionError("This university was already deleted.");
  return null;
});
