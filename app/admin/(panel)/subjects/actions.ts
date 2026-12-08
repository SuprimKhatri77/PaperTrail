"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { subjectInput } from "@/lib/catalog/schemas";
import { termLabel } from "@/lib/catalog/terms";
import { db } from "@/lib/db";
import { programs, subjects } from "@/lib/db/schema";

async function assertTermInProgram(programId: string, term: number) {
  const [program] = await db
    .select({ termSystem: programs.termSystem, termCount: programs.termCount })
    .from(programs)
    .where(eq(programs.id, programId));
  if (!program) throw new ActionError("This program no longer exists.");
  if (term > program.termCount) {
    const message = `This program has ${program.termCount} terms; ${termLabel(program.termSystem, term)} is out of range.`;
    throw new ActionError(message, { term: message });
  }
}

export const createSubject = adminAction(subjectInput, async (input) => {
  const { name, slug, code, description } = input;
  if (input.parent === "program") {
    await assertTermInProgram(input.programId, input.term);
    const [row] = await db
      .insert(subjects)
      .values({ name, slug, code, description, programId: input.programId, term: input.term })
      .returning({ id: subjects.id });
    return { id: row.id };
  }
  const [row] = await db
    .insert(subjects)
    .values({ name, slug, code, description, classId: input.classId })
    .returning({ id: subjects.id });
  return { id: row.id };
});

const [programSubject, classSubject] = subjectInput.options;
const updateSubjectInput = z.discriminatedUnion("parent", [
  programSubject.extend({ id: z.uuid() }),
  classSubject.extend({ id: z.uuid() }),
]);

// The parent can't change: the stored program or class wins over the input.
export const updateSubject = adminAction(updateSubjectInput, async (input) => {
  const { id, name, slug, code, description } = input;
  const [existing] = await db
    .select({ programId: subjects.programId })
    .from(subjects)
    .where(eq(subjects.id, id));
  if (!existing) throw new ActionError("This subject no longer exists.");

  let term: number | null = null;
  if (existing.programId) {
    if (input.parent !== "program") throw new ActionError("This subject belongs to a program.");
    term = input.term;
    await assertTermInProgram(existing.programId, term);
  }

  const [row] = await db
    .update(subjects)
    .set({ name, slug, code, description, term })
    .where(eq(subjects.id, id))
    .returning({ id: subjects.id });
  if (!row) throw new ActionError("This subject no longer exists.");
  return { id: row.id };
});

export const deleteSubject = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(subjects).where(eq(subjects.id, id)).returning({ id: subjects.id });
  if (!row) throw new ActionError("This subject was already deleted.");
  return null;
});
