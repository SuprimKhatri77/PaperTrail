import "server-only";

import { and, eq, like } from "drizzle-orm";
import type { z } from "zod";

import { ActionError } from "@/lib/admin/action";
import { dedupeSlug, defaultResourceTitle, resourceSlug } from "@/lib/catalog/resources";
import type { resourceInput } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { resources, subjects } from "@/lib/db/schema";

/*
 * Shared by the admin's resource actions and the approval of a student's
 * submission. Kept out of the "use server" modules: every async function
 * exported from one of those becomes a server action anyone can call.
 */

type ResourceFields = z.output<typeof resourceInput>;

/** Title, slug and the kind-specific columns, derived the same way on create and update. */
export async function resourceColumns(input: ResourceFields, excludeId?: string) {
  const isNote = input.kind === "note";
  const fields = {
    kind: input.kind,
    year: input.year ?? null,
    yearFrom: input.kind === "question_paper" ? (input.yearFrom ?? null) : null,
    examLabel: input.kind === "question_paper" ? (input.examLabel ?? null) : null,
    unitNumber: isNote ? (input.unitNumber ?? null) : null,
    unitTitle: isNote ? (input.unitTitle ?? null) : null,
    description: input.description ?? null,
  };
  const title = input.title ?? defaultResourceTitle(fields);
  const base = resourceSlug({ ...fields, title }) || "untitled";

  const taken = await db
    .select({ id: resources.id, slug: resources.slug })
    .from(resources)
    .where(and(eq(resources.subjectId, input.subjectId), like(resources.slug, `${base}%`)));
  const slug = dedupeSlug(
    base,
    taken.filter((row) => row.id !== excludeId).map((row) => row.slug),
  );

  return { ...fields, title, slug };
}

export async function assertSubjectExists(subjectId: string) {
  const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
  if (!subject)
    throw new ActionError("That subject no longer exists. Pick another one.", { subjectId: "Pick a subject" });
}
