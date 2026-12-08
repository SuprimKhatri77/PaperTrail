"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { schoolClassInput } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { schoolClasses } from "@/lib/db/schema";

export const createSchoolClass = adminAction(schoolClassInput, async (input) => {
  const [row] = await db.insert(schoolClasses).values(input).returning({ id: schoolClasses.id });
  return { id: row.id };
});

export const updateSchoolClass = adminAction(
  schoolClassInput.extend({ id: z.uuid() }),
  async ({ id, ...input }) => {
    const [row] = await db
      .update(schoolClasses)
      .set(input)
      .where(eq(schoolClasses.id, id))
      .returning({ id: schoolClasses.id });
    if (!row) throw new ActionError("This class no longer exists.");
    return { id: row.id };
  },
);

export const deleteSchoolClass = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(schoolClasses).where(eq(schoolClasses.id, id)).returning({ id: schoolClasses.id });
  if (!row) throw new ActionError("This class was already deleted.");
  return null;
});
