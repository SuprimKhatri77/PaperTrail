"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { claimSubjectAddress, recordSubjectAddressChange } from "@/lib/admin/subject-address";
import { subjectInput } from "@/lib/catalog/schemas";
import { termLabel } from "@/lib/catalog/terms";
import { db } from "@/lib/db";
import { classStreams, programs, subjects, subjectStreams } from "@/lib/db/schema";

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

/** Replaces a class subject's streams. Each must be a stream of that class (the foreign keys check it too). */
async function setSubjectStreams(
  tx: Pick<typeof db, "select" | "insert" | "delete">,
  subjectId: string,
  classId: string,
  streamIds: string[],
) {
  if (streamIds.length > 0) {
    const found = await tx
      .select({ id: classStreams.id })
      .from(classStreams)
      .where(and(eq(classStreams.classId, classId), inArray(classStreams.id, streamIds)));
    if (found.length !== streamIds.length) {
      const message = "A stream you picked was deleted. Reload the page and pick again.";
      throw new ActionError(message, { streamIds: message });
    }
  }
  await tx.delete(subjectStreams).where(eq(subjectStreams.subjectId, subjectId));
  if (streamIds.length > 0) {
    await tx.insert(subjectStreams).values(streamIds.map((streamId) => ({ subjectId, streamId, classId })));
  }
}

export const createSubject = adminAction(subjectInput, async (input) => {
  const { name, slug, code, description } = input;
  if (input.parent === "program") {
    const { programId, term } = input;
    await assertTermInProgram(programId, term);
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(subjects)
        .values({ name, slug, code, description, programId, term })
        .returning({ id: subjects.id });
      await claimSubjectAddress(tx, { programId, classId: null }, slug);
      return row.id;
    });
    return { id };
  }
  const { classId, streamIds } = input;
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(subjects)
      .values({ name, slug, code, description, classId })
      .returning({ id: subjects.id });
    await claimSubjectAddress(tx, { programId: null, classId }, slug);
    await setSubjectStreams(tx, row.id, classId, streamIds ?? []);
    return row.id;
  });
  return { id };
});

const [programSubject, classSubject] = subjectInput.options;
const updateSubjectInput = z.discriminatedUnion("parent", [
  programSubject.extend({ id: z.uuid() }),
  classSubject.extend({ id: z.uuid() }),
]);

// The parent can't change: the stored program or class wins over the input. A changed slug or term leaves a redirect.
export const updateSubject = adminAction(updateSubjectInput, async (input) => {
  const { id, name, slug, code, description } = input;
  const [existing] = await db
    .select({ programId: subjects.programId, classId: subjects.classId, slug: subjects.slug, term: subjects.term })
    .from(subjects)
    .where(eq(subjects.id, id));
  if (!existing) throw new ActionError("This subject no longer exists.");

  let term: number | null = null;
  if (existing.programId) {
    if (input.parent !== "program") throw new ActionError("This subject belongs to a program.");
    term = input.term;
    await assertTermInProgram(existing.programId, term);
  } else if (input.parent !== "class") {
    throw new ActionError("This subject belongs to a class.");
  }

  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(subjects)
      .set({ name, slug, code, description, term })
      .where(eq(subjects.id, id))
      .returning({ id: subjects.id });
    if (!row) throw new ActionError("This subject no longer exists.");
    // A new slug or term is a new address: the old one redirects here.
    await recordSubjectAddressChange(tx, id, existing, existing, { slug, term });
    if (existing.classId && input.parent === "class" && input.streamIds) {
      await setSubjectStreams(tx, id, existing.classId, input.streamIds);
    }
  });
  return { id };
});

export const deleteSubject = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const [row] = await db.delete(subjects).where(eq(subjects.id, id)).returning({ id: subjects.id });
  if (!row) throw new ActionError("This subject was already deleted.");
  return null;
});
