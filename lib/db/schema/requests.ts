import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, primaryKey, smallint, timestamp, uuid } from "drizzle-orm/pg-core";

import { subjects } from "./catalog";

/**
 * How many students asked for a subject's question paper of a year that
 * isn't on the site ("Request this paper"). One counter row per subject and
 * year; who asked is never stored (each visitor counts once, checked in
 * Redis with a keyed hash of their IP, see lib/requests/actions.ts).
 *
 * Rows stay when the paper is published: reads skip a year that a published
 * paper covers, so a paper taken down again brings its requests back.
 */
export const paperRequests = pgTable(
  "paper_requests",
  {
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    year: smallint().notNull(),
    count: integer().notNull().default(1),
    firstRequestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastRequestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.subjectId, t.year] }),
    index("paper_requests_most_wanted_idx").on(t.count.desc(), t.lastRequestedAt.desc()),
    check("paper_requests_year_range", sql`${t.year} between 1950 and 2200`),
    check("paper_requests_count_positive", sql`${t.count} > 0`),
  ],
);

export type PaperRequest = typeof paperRequests.$inferSelect;

/**
 * Requests for any paper of a subject that has none on the site yet ("Request
 * papers"): its page can't know which years exist, so it asks for no year.
 * One counter row per subject, kept the same way as paper_requests.
 *
 * Rows stay when a paper is published: reads skip a subject that has a
 * published question paper, so taking it down again brings the requests back.
 */
export const subjectPaperRequests = pgTable(
  "subject_paper_requests",
  {
    subjectId: uuid()
      .primaryKey()
      .references(() => subjects.id, { onDelete: "cascade" }),
    count: integer().notNull().default(1),
    firstRequestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastRequestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("subject_paper_requests_most_wanted_idx").on(t.count.desc(), t.lastRequestedAt.desc()),
    check("subject_paper_requests_count_positive", sql`${t.count} > 0`),
  ],
);

export type SubjectPaperRequest = typeof subjectPaperRequests.$inferSelect;
