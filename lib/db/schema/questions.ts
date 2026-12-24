import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { resources, resourceStatus, subjects } from "./catalog";

/*
 * Questions worked out from a subject's past papers and syllabus, by the
 * admin's agent through the MCP server (app/api/mcp). The agent writes drafts
 * only; the admin reads, edits and publishes them, and only published ones
 * reach the subject's page.
 */

/**
 * What the agent read from one paper (the papers are scans, so it reads the
 * page pictures itself). Kept so a paper is read once: later requests work
 * from this text. Admin and agent only; never shown to students as is.
 */
export const paperTexts = pgTable("paper_texts", {
  resourceId: uuid()
    .primaryKey()
    .references(() => resources.id, { onDelete: "cascade" }),
  /** Markdown: one "## <year> <exam>" heading per paper the PDF holds, the questions numbered as printed. */
  text: text().notNull(),
  /** Who read it, e.g. "Claude (MCP)". */
  readBy: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** repeated: asked in past papers (its sources say where); practice: suggested from the syllabus. */
export const subjectQuestionKind = pgEnum("subject_question_kind", ["repeated", "practice"]);

export const subjectQuestions = pgTable(
  "subject_questions",
  {
    id: uuid().primaryKey().defaultRandom(),
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    kind: subjectQuestionKind().notNull(),
    /** The question as a student would read it; plain text with simple Markdown. */
    text: text().notNull(),
    /** Syllabus unit or topic, e.g. "Unit 3: Boolean algebra". */
    topic: text(),
    /** Usual marks, when the papers agree. */
    marks: smallint(),
    status: resourceStatus().notNull().default("draft"),
    /** Order among the subject's questions of the same kind, lowest first. */
    position: integer().notNull().default(0),
    publishedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("subject_questions_subject_idx").on(t.subjectId, t.kind, t.status, t.position),
    check("subject_questions_text_present", sql`length(trim(${t.text})) > 0`),
    check("subject_questions_published_has_date", sql`${t.status} = 'draft' or ${t.publishedAt} is not null`),
    check("subject_questions_marks_range", sql`${t.marks} is null or ${t.marks} between 1 and 100`),
  ],
);

/**
 * Where a repeated question was asked: which exam (year and session, e.g.
 * 2025 "Fall"), its number there ("3(b)"), and the PDF it is printed in. A
 * PDF can hold several exams, and the same exam can be scanned into two
 * PDFs, so a question names each exam once: "asked in 2 exams" means two
 * different sittings, never one scanned twice. The page's years come from
 * these rows, so they only ever name papers that exist.
 */
export const subjectQuestionSources = pgTable(
  "subject_question_sources",
  {
    questionId: uuid()
      .notNull()
      .references(() => subjectQuestions.id, { onDelete: "cascade" }),
    year: smallint().notNull(),
    /** The sitting as the paper prints it: "Fall", "Spring", "Fall back", "Model question". */
    session: text().notNull(),
    /** The PDF it is printed in; when two PDFs hold the same exam, either one. */
    resourceId: uuid()
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    /** The question's number in that paper, e.g. "3(b)". */
    label: text(),
  },
  (t) => [
    primaryKey({ columns: [t.questionId, t.year, t.session] }),
    index("subject_question_sources_resource_idx").on(t.resourceId),
    check("subject_question_sources_year_range", sql`${t.year} between 1950 and 2200`),
    check("subject_question_sources_session_present", sql`length(trim(${t.session})) > 0`),
  ],
);

/** What changes a catalog edit made, field by field: `{ title: { from: "2026", to: "2023–2026" } }`. */
export type CatalogEditChanges = Record<string, { from: unknown; to: unknown }>;

/** What an agent edit touched: a paper (any resource) or a subject. */
export const catalogEditTarget = pgEnum("catalog_edit_target", [
  "resource",
  "subject",
  "university",
  "program",
  "stream",
]);

/**
 * Every change the admin's agent makes to the live catalog (a paper's
 * years, a subject's code) through the MCP server, with its reason and the
 * values before and after, so the admin can see what changed and put it
 * back. No foreign key: the log outlives a deleted paper.
 */
export const catalogEdits = pgTable(
  "catalog_edits",
  {
    id: uuid().primaryKey().defaultRandom(),
    target: catalogEditTarget().notNull(),
    targetId: uuid().notNull(),
    changes: jsonb().$type<CatalogEditChanges>().notNull(),
    reason: text().notNull(),
    /** Who made it, e.g. "Claude (MCP)". */
    madeBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("catalog_edits_target_idx").on(t.target, t.targetId, t.createdAt.desc()),
    index("catalog_edits_created_idx").on(t.createdAt.desc()),
    check("catalog_edits_reason_present", sql`length(trim(${t.reason})) > 0`),
  ],
);

export type CatalogEdit = typeof catalogEdits.$inferSelect;
export type PaperText = typeof paperTexts.$inferSelect;
export type SubjectQuestion = typeof subjectQuestions.$inferSelect;
export type SubjectQuestionSource = typeof subjectQuestionSources.$inferSelect;
export type SubjectQuestionKind = (typeof subjectQuestionKind.enumValues)[number];
