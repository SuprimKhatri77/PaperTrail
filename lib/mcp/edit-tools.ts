import "server-only";

import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/lib/db";
import { catalogEdits, resources, subjects, type CatalogEditChanges } from "@/lib/db/schema";
import { catalogChanged } from "./catalog-changed";
import { defineTool, ToolError } from "./protocol";

/*
 * Fixes to the live catalog by the admin's agent: a paper recorded as 2026
 * that holds the 2023–2026 exams, a vague title, a subject's code. Only
 * these fields, the admin form's limits, and never a page's address (the
 * slug stays, so links and search results keep working). Every edit is
 * logged in catalog_edits with its reason and the values before, so the
 * admin can see it and put it back. Nothing here deletes or (un)publishes.
 */

const madeBy = "Claude (MCP)";
const reason = z
  .string()
  .trim()
  .min(5)
  .max(500)
  .describe('Why, in a sentence the admin will read: "The PDF holds the 2023 Fall to 2026 Spring exams"');
/** Text the admin may also clear: null clears it, leaving it out keeps it. */
const clearable = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
const year = z.number().int().min(1950);

/** The changed fields only, `{ field: { from, to } }`; values equal to the current ones are dropped. */
function diff<Row extends Record<string, unknown>>(current: Row, next: Partial<Row>): CatalogEditChanges {
  const changes: CatalogEditChanges = {};
  for (const [field, to] of Object.entries(next)) {
    if (to === undefined) continue;
    const from = current[field];
    if (from !== to) changes[field] = { from: from ?? null, to };
  }
  return changes;
}

export const updatePaper = defineTool({
  name: "update_paper",
  title: "Fix a paper's details",
  description:
    "Fixes a question paper's, syllabus's or note's details on the live site when what you read shows they are " +
    "wrong or unclear: its years (a PDF recorded as 2026 that holds the 2023 to 2026 exams), title, exam label or " +
    "description. Only the fields you give change; null clears an optional one. The page keeps its address. The " +
    "change shows on the site at once and is logged with your reason, so the admin can review it. Don't use it " +
    "for taste: only for facts the scan shows, or a title a student would search for.",
  input: z.object({
    resourceId: z.uuid(),
    title: z.string().trim().min(1).max(200).optional(),
    years: z
      .object({ from: year, to: year })
      .refine((range) => range.from <= range.to, { message: "from must not be after to" })
      .optional()
      .describe("Question papers: the oldest and newest exam the PDF holds (the same year twice for one)"),
    year: year
      .nullable()
      .optional()
      .describe("Syllabi and notes: the year it took effect or was written; null clears it"),
    examLabel: clearable(80).describe('Question papers: e.g. "Fall regular", "Spring back", "Model question"'),
    description: clearable(2000),
    reason,
  }),
  annotations: { destructiveHint: false, idempotentHint: true },
  async run({ resourceId, reason, ...fields }) {
    const [current] = await db
      .select({
        kind: resources.kind,
        title: resources.title,
        year: resources.year,
        yearFrom: resources.yearFrom,
        examLabel: resources.examLabel,
        description: resources.description,
      })
      .from(resources)
      .where(eq(resources.id, resourceId));
    if (!current) throw new ToolError(`No paper with id ${resourceId}; get_subject lists a subject's papers.`);

    const latest = new Date().getFullYear() + 1;
    const next: Partial<typeof current> = { title: fields.title, description: fields.description };
    if (current.kind === "question_paper") {
      if (fields.year !== undefined) throw new ToolError("A question paper's years go in `years` ({ from, to }).");
      if (fields.years) {
        if (fields.years.to > latest) throw new ToolError(`${fields.years.to} is in the future.`);
        next.year = fields.years.to;
        next.yearFrom = fields.years.from === fields.years.to ? null : fields.years.from;
      }
      next.examLabel = fields.examLabel;
    } else {
      if (fields.years || fields.examLabel !== undefined) {
        throw new ToolError(`This is a ${current.kind}: only question papers have a year range and an exam label.`);
      }
      if (fields.year != null && fields.year > latest) throw new ToolError(`${fields.year} is in the future.`);
      next.year = fields.year;
    }

    const changes = diff(current, next);
    if (Object.keys(changes).length === 0) throw new ToolError("Nothing to change: the paper already says that.");
    await db.transaction(async (tx) => {
      const set = Object.fromEntries(Object.entries(changes).map(([field, change]) => [field, change.to]));
      await tx.update(resources).set(set).where(eq(resources.id, resourceId));
      await tx.insert(catalogEdits).values({ target: "resource", targetId: resourceId, changes, reason, madeBy });
    });
    catalogChanged();
    return { updated: true, resourceId, changes };
  },
});

export const updateSubject = defineTool({
  name: "update_subject",
  title: "Fix a subject's details",
  description:
    "Fixes a subject's name, course code or description on the live site when the syllabus or papers show it " +
    'differently (the syllabus prints "MTH230" and the site says "MTH 301"). Only the fields you give change; ' +
    "null clears the code or description. The page keeps its address. Logged with your reason for the admin.",
  input: z.object({
    subjectId: z.uuid(),
    name: z.string().trim().min(1).max(160).optional(),
    code: clearable(32),
    description: clearable(2000),
    reason,
  }),
  annotations: { destructiveHint: false, idempotentHint: true },
  async run({ subjectId, reason, ...fields }) {
    const [current] = await db
      .select({ name: subjects.name, code: subjects.code, description: subjects.description })
      .from(subjects)
      .where(eq(subjects.id, subjectId));
    if (!current) throw new ToolError(`No subject with id ${subjectId}; find it with list_subjects.`);
    const changes = diff(current, fields);
    if (Object.keys(changes).length === 0) throw new ToolError("Nothing to change: the subject already says that.");
    await db.transaction(async (tx) => {
      const set = Object.fromEntries(Object.entries(changes).map(([field, change]) => [field, change.to]));
      await tx.update(subjects).set(set).where(eq(subjects.id, subjectId));
      await tx.insert(catalogEdits).values({ target: "subject", targetId: subjectId, changes, reason, madeBy });
    });
    catalogChanged();
    return { updated: true, subjectId, changes };
  },
});

export const listCatalogEdits = defineTool({
  name: "list_catalog_edits",
  title: "List your catalog edits",
  description:
    "The edits made through update_paper and update_subject, newest first, with each field's value before and " +
    "after: to check what you changed, or to put a value back with the same tool.",
  input: z.object({
    targetId: z.uuid().optional().describe("Only the edits to this paper or subject"),
    limit: z.number().int().min(1).max(100).default(20),
  }),
  annotations: { readOnlyHint: true },
  async run({ targetId, limit }) {
    const rows = await db
      .select()
      .from(catalogEdits)
      .where(targetId ? eq(catalogEdits.targetId, targetId) : undefined)
      .orderBy(desc(catalogEdits.createdAt))
      .limit(limit);
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  },
});

export const editTools = [updatePaper, updateSubject, listCatalogEdits];
