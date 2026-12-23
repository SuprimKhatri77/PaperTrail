import { relations, sql } from "drizzle-orm";
import { check, index, integer, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { fileKind, resourceKind, subjects } from "./catalog";

/*
 * Papers and notes students send in, waiting for an admin.
 *
 *   student uploads files → submission_uploads (not sent yet)
 *   student sends the form → submissions + submission_files (the review queue)
 *   admin approves → a published resource with the same files; the submission is deleted
 *   admin rejects → the submission and its stored files are deleted
 *
 * Kept apart from resources on purpose: every public read (subject pages,
 * search, the explorer, the sitemap, counts, cached pages) reads resources
 * only, so nothing here can show up on the site, whatever a query filters on.
 * The sender's name and email are personal data: admin pages only.
 */

export const submissions = pgTable(
  "submissions",
  {
    id: uuid().primaryKey().defaultRandom(),
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    /** Students send question papers or notes; a syllabus is the admin's call when approving. */
    kind: resourceKind().notNull(),
    /** The exam year for a question paper; optional for notes. */
    year: smallint(),
    /** Optional, e.g. "Fall regular" or "Back". */
    examLabel: text(),
    /** Optional, for the admin only. */
    submitterName: text(),
    /** Optional, for the admin only (to say thanks or ask about the file). */
    submitterEmail: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("submissions_created_at_idx").on(t.createdAt),
    index("submissions_subject_id_idx").on(t.subjectId),
    check("submissions_kind_sent_by_students", sql`${t.kind} in ('question_paper', 'note')`),
    check("submissions_paper_has_year", sql`${t.kind} <> 'question_paper' or ${t.year} is not null`),
    check("submissions_year_range", sql`${t.year} is null or ${t.year} between 1950 and 2200`),
    check("submissions_exam_label_only_on_papers", sql`${t.kind} = 'question_paper' or ${t.examLabel} is null`),
    check(
      "submissions_text_lengths",
      sql`coalesce(char_length(${t.examLabel}), 0) <= 80
        and coalesce(char_length(${t.submitterName}), 0) <= 80
        and coalesce(char_length(${t.submitterEmail}), 0) <= 254`,
    ),
  ],
);

export const submissionFiles = pgTable(
  "submission_files",
  {
    id: uuid().primaryKey().defaultRandom(),
    submissionId: uuid()
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    /** Page order for images; 0 for a single PDF. */
    position: smallint().notNull().default(0),
    kind: fileKind().notNull(),
    /** Storage key (UploadThing file key). */
    storageKey: text().notNull().unique(),
    url: text().notNull(),
    name: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    width: integer(),
    height: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("submission_files_submission_position_key").on(t.submissionId, t.position),
    check("submission_files_size_positive", sql`${t.sizeBytes} > 0`),
  ],
);

/**
 * Files a student uploaded but hasn't sent with the form yet. Written by the
 * UploadThing completion callback (server side), so a submission can only
 * name files that really reached storage, with the size and type storage
 * reported. Like pending_uploads, abandoned rows are cleaned up daily.
 */
export const submissionUploads = pgTable(
  "submission_uploads",
  {
    storageKey: text().primaryKey(),
    url: text().notNull(),
    name: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("submission_uploads_created_at_idx").on(t.createdAt)],
);

export const submissionsRelations = relations(submissions, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [submissions.subjectId],
    references: [subjects.id],
  }),
  files: many(submissionFiles),
}));

export const submissionFilesRelations = relations(submissionFiles, ({ one }) => ({
  submission: one(submissions, {
    fields: [submissionFiles.submissionId],
    references: [submissions.id],
  }),
}));

export type Submission = typeof submissions.$inferSelect;
export type SubmissionFile = typeof submissionFiles.$inferSelect;
