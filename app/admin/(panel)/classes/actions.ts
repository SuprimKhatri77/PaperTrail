"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { classStreamInput, schoolClassInput } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { classStreams, schoolClasses } from "@/lib/db/schema";

export const createSchoolClass = adminAction(schoolClassInput, async (input) => {
  const [row] = await db.insert(schoolClasses).values(input).returning({ id: schoolClasses.id });
  return { id: row.id };
});

export const updateSchoolClass = adminAction(schoolClassInput.extend({ id: z.uuid() }), async ({ id, ...input }) => {
  const [row] = await db
    .update(schoolClasses)
    .set(input)
    .where(eq(schoolClasses.id, id))
    .returning({ id: schoolClasses.id });
  if (!row) throw new ActionError("This class no longer exists.");
  return { id: row.id };
});

export const deleteSchoolClass = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(schoolClasses).where(eq(schoolClasses.id, id)).returning({ id: schoolClasses.id });
  if (!row) throw new ActionError("This class was already deleted.");
  return null;
});

// --------------------------------------------------------------------- streams

/** A new stream goes last. */
export const createClassStream = adminAction(classStreamInput, async ({ classId, name, slug }) => {
  const [row] = await db
    .insert(classStreams)
    .values({
      classId,
      name,
      slug,
      position: sql`(select coalesce(max(${classStreams.position}), -1) + 1 from ${classStreams} where ${classStreams.classId} = ${classId})`,
    })
    .returning({ id: classStreams.id });
  return { id: row.id };
});

export const updateClassStream = adminAction(
  classStreamInput.omit({ classId: true }).extend({ id: z.uuid() }),
  async ({ id, name, slug }) => {
    const [row] = await db
      .update(classStreams)
      .set({ name, slug })
      .where(eq(classStreams.id, id))
      .returning({ id: classStreams.id });
    if (!row) throw new ActionError("This stream no longer exists.");
    return { id: row.id };
  },
);

/** Unlinks its subjects (they and their uploads stay in the class). */
export const deleteClassStream = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(classStreams).where(eq(classStreams.id, id)).returning({ id: classStreams.id });
  if (!row) throw new ActionError("This stream was already deleted.");
  return null;
});

/** Saves a class's stream order: `ids` is every stream of the class, each once, first to last. */
export const reorderClassStreams = adminAction(
  z.object({ classId: z.uuid(), ids: z.array(z.uuid()).min(1).max(30) }),
  async ({ classId, ids }) => {
    await db.transaction(async (tx) => {
      const current = await tx
        .select({ id: classStreams.id })
        .from(classStreams)
        .where(eq(classStreams.classId, classId))
        .orderBy(asc(classStreams.position))
        .for("update");
      const known = new Set(current.map((row) => row.id));
      const same = new Set(ids).size === ids.length && ids.length === known.size && ids.every((id) => known.has(id));
      if (!same) throw new ActionError("This class's streams changed since the page loaded. Reload and try again.");
      for (const [position, id] of ids.entries()) {
        await tx
          .update(classStreams)
          .set({ position })
          .where(and(eq(classStreams.id, id), eq(classStreams.classId, classId)));
      }
    });
    return null;
  },
);
