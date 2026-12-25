import "server-only";

import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/lib/db";
import { setQuestionStatus } from "@/lib/admin/questions";
import { recordSubjectAddressChange } from "@/lib/admin/subject-address";
import { isValidSlug } from "@/lib/catalog/slug";
import { catalogEdits, resources, subjectQuestions, subjects, type CatalogEditChanges } from "@/lib/db/schema";
import { catalogChanged } from "./catalog-changed";
import { defineTool, ToolError } from "./protocol";

/*
 * Fixes to the live catalog by the admin's agent: a paper recorded as 2026
 * that holds the 2023–2026 exams, a vague title, a subject's code. Only
 * these fields, the admin form's limits, and never a paper's address. A
 * subject's address (its slug) can be fixed, and its old one redirects, so
 * links and search results keep working. Every edit is logged in
 * catalog_edits with its reason and the values before, so the admin can see
 * it and put it back. Nothing here deletes: publish_questions
 * (un)publishes questions, and hide_paper can only take a paper back to
 * drafts (a duplicate scan, say); publishing a paper stays with the admin.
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
    "null clears the code or description. The page keeps its address unless you give a slug: fix one only when it " +
    "is plainly wrong (it names another subject), and the old address, and its papers' addresses, redirect to the " +
    "new one. Logged with your reason for the admin.",
  input: z.object({
    subjectId: z.uuid(),
    name: z.string().trim().min(1).max(160).optional(),
    code: clearable(32),
    description: clearable(2000),
    slug: z
      .string()
      .trim()
      .optional()
      .describe('The last part of its page address, in lowercase words joined by hyphens: "discrete-mathematics"'),
    reason,
  }),
  annotations: { destructiveHint: false, idempotentHint: true },
  async run({ subjectId, reason, ...fields }) {
    const [current] = await db
      .select({
        name: subjects.name,
        code: subjects.code,
        description: subjects.description,
        slug: subjects.slug,
        term: subjects.term,
        programId: subjects.programId,
        classId: subjects.classId,
      })
      .from(subjects)
      .where(eq(subjects.id, subjectId));
    if (!current) throw new ToolError(`No subject with id ${subjectId}; find it with list_subjects.`);
    const { term, programId, classId, ...editable } = current;
    const { slug } = fields;
    if (slug !== undefined && slug !== current.slug) {
      if (!isValidSlug(slug)) {
        throw new ToolError(
          `"${slug}" can't be an address: use lowercase letters and numbers in words joined by single hyphens, ` +
            "up to 80 characters.",
        );
      }
      // Unique within the program's term or the class (the database's indexes say the same).
      const sameParent = programId
        ? and(eq(subjects.programId, programId), eq(subjects.term, term!))
        : eq(subjects.classId, classId!);
      const [taken] = await db
        .select({ name: subjects.name })
        .from(subjects)
        .where(and(sameParent, eq(subjects.slug, slug), ne(subjects.id, subjectId)))
        .limit(1);
      if (taken) {
        const where = programId ? "this term" : "this class";
        throw new ToolError(`"${taken.name}" in ${where} already has the address "${slug}". Pick another.`);
      }
    }
    const changes = diff(editable, fields);
    if (Object.keys(changes).length === 0) throw new ToolError("Nothing to change: the subject already says that.");
    await db.transaction(async (tx) => {
      const set = Object.fromEntries(Object.entries(changes).map(([field, change]) => [field, change.to]));
      await tx.update(subjects).set(set).where(eq(subjects.id, subjectId));
      if (changes.slug) {
        await recordSubjectAddressChange(
          tx,
          subjectId,
          { programId, classId },
          { slug: current.slug, term },
          { slug: String(changes.slug.to), term },
        );
      }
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
    "The edits made through update_paper, update_subject, publish_questions and hide_paper, newest first, with each field's value before and " +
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

const publishedCount = (executor: Pick<typeof db, "select">, subjectId: string) =>
  executor
    .select({ count: sql<number>`count(*)::int` })
    .from(subjectQuestions)
    .where(and(eq(subjectQuestions.subjectId, subjectId), eq(subjectQuestions.status, "published")))
    .then(([row]) => row?.count ?? 0);

export const publishQuestions = defineTool({
  name: "publish_questions",
  title: "Publish or unpublish questions",
  description:
    "Publishes a subject's questions, so students see them on the subject's page, or moves published ones back " +
    "to drafts. Only when the admin asks you to: drafts are there for the admin to review. Give questionIds (from " +
    "get_subject), or kind to change every question of that kind. Logged with your reason for the admin.",
  input: z.object({
    subjectId: z.uuid(),
    status: z.enum(["published", "draft"]).describe("published: students see them; draft: hide them again"),
    questionIds: z.array(z.uuid()).min(1).max(500).optional(),
    kind: z.enum(["repeated", "practice"]).optional().describe("Without questionIds: every question of this kind"),
    reason,
  }),
  annotations: { destructiveHint: false, idempotentHint: true },
  async run({ subjectId, status, questionIds, kind, reason }) {
    if (!questionIds && !kind) throw new ToolError("Give questionIds, or kind to change every question of a kind.");
    const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
    if (!subject) throw new ToolError(`No subject with id ${subjectId}; find it with list_subjects.`);

    const rows = await db
      .select({ id: subjectQuestions.id, status: subjectQuestions.status })
      .from(subjectQuestions)
      .where(
        and(
          eq(subjectQuestions.subjectId, subjectId),
          questionIds ? inArray(subjectQuestions.id, questionIds) : eq(subjectQuestions.kind, kind!),
        ),
      );
    if (questionIds) {
      const found = new Set(rows.map((row) => row.id));
      const unknown = questionIds.filter((id) => !found.has(id));
      if (unknown.length) {
        throw new ToolError(`Not questions of this subject: ${unknown.join(", ")}. get_subject lists its questions.`);
      }
    }
    const ids = rows.filter((row) => row.status !== status).map((row) => row.id);
    if (!ids.length)
      throw new ToolError(
        `Nothing to change: they are all ${status === "published" ? "published" : "drafts"} already.`,
      );

    const result = await db.transaction(async (tx) => {
      const before = await publishedCount(tx, subjectId);
      const changed = await setQuestionStatus({ subjectId, ids, status }, tx);
      const after = await publishedCount(tx, subjectId);
      const changes: CatalogEditChanges = { publishedQuestions: { from: before, to: after } };
      await tx.insert(catalogEdits).values({ target: "subject", targetId: subjectId, changes, reason, madeBy });
      return { changed, published: after };
    });
    catalogChanged();
    return { ...result, subjectId };
  },
});

export const hidePaper = defineTool({
  name: "hide_paper",
  title: "Hide a paper",
  description:
    "Takes a published question paper, syllabus or note back to drafts, so students no longer see it: for a " +
    "duplicate (the same exams scanned twice) or a wrong upload. It is not deleted, and the admin can publish it " +
    "again. Before hiding a duplicate, cite its exams from the other PDF in the questions (save_draft_questions). " +
    "Logged with your reason for the admin.",
  input: z.object({ resourceId: z.uuid(), reason }),
  annotations: { destructiveHint: false, idempotentHint: true },
  async run({ resourceId, reason }) {
    const [current] = await db
      .select({ status: resources.status, title: resources.title })
      .from(resources)
      .where(eq(resources.id, resourceId));
    if (!current) throw new ToolError(`No paper with id ${resourceId}; get_subject lists a subject's papers.`);
    if (current.status === "draft") throw new ToolError("Nothing to change: it is already a draft.");
    const changes: CatalogEditChanges = { status: { from: "published", to: "draft" } };
    await db.transaction(async (tx) => {
      await tx.update(resources).set({ status: "draft", publishedAt: null }).where(eq(resources.id, resourceId));
      await tx.insert(catalogEdits).values({ target: "resource", targetId: resourceId, changes, reason, madeBy });
    });
    catalogChanged();
    return { hidden: true, resourceId, title: current.title };
  },
});

export const editTools = [updatePaper, updateSubject, publishQuestions, hidePaper, listCatalogEdits];
