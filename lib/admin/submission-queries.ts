import "server-only";

import { and, asc, count, eq, sql, sum } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { programs, schoolClasses, subjects, submissionFiles, submissions, universities } from "@/lib/db/schema";
import { matchesSearch } from "@/lib/db/text-search";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin reads for the review queue of papers and notes students sent in.
 * The sender's name and email are personal data: read here for admin pages
 * only, never by public queries.
 */

const contextColumns = {
  subject: { id: subjects.id, slug: subjects.slug, name: subjects.name, term: subjects.term },
  program: {
    id: programs.id,
    slug: programs.slug,
    shortName: programs.shortName,
    name: programs.name,
    termSystem: programs.termSystem,
  },
  university: { slug: universities.slug, shortName: universities.shortName, name: universities.name },
  schoolClass: { id: schoolClasses.id, slug: schoolClasses.slug, name: schoolClasses.name },
};

const none = sql`''::tsvector`;
const placeVectors = sql`${subjects.search}
  || coalesce(${programs.search}, ${none})
  || coalesce(${universities.search}, ${none})
  || coalesce(${schoolClasses.search}, ${none})`;

export type SubmissionFilters = {
  q?: string;
  kind?: "question_paper" | "note" | null;
  page?: number;
  limit?: number;
};

/** One page of the queue, oldest first (first come, first reviewed), with the total for the filters. */
export async function listSubmissionsForAdmin({ q = "", kind, page = 1, limit = PAGE_SIZE }: SubmissionFilters = {}) {
  const where = and(matchesSearch(placeVectors, q), kind ? eq(submissions.kind, kind) : undefined);
  const joined = <T extends PgSelect>(query: T) =>
    query
      .innerJoin(subjects, eq(submissions.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(where);

  const [rows, [total]] = await Promise.all([
    joined(
      db
        .select({
          id: submissions.id,
          kind: submissions.kind,
          year: submissions.year,
          examLabel: submissions.examLabel,
          submitterName: submissions.submitterName,
          submitterEmail: submissions.submitterEmail,
          createdAt: submissions.createdAt,
          fileCount: db.$count(submissionFiles, eq(submissionFiles.submissionId, submissions.id)),
          ...contextColumns,
        })
        .from(submissions)
        .$dynamic(),
    )
      .orderBy(asc(submissions.createdAt), asc(submissions.id))
      .limit(limit)
      .offset(pageOffset(page, limit)),
    joined(db.select({ count: count() }).from(submissions).$dynamic()),
  ]);
  return { rows, total: total?.count ?? 0 };
}

export type AdminSubmissionRow = Awaited<ReturnType<typeof listSubmissionsForAdmin>>["rows"][number];

/** One submission with its files (in page order) and where it was sent for. */
export async function getSubmissionForAdmin(id: string) {
  const [submission, [context], [size]] = await Promise.all([
    db.query.submissions.findFirst({
      where: eq(submissions.id, id),
      with: { files: { orderBy: asc(submissionFiles.position) } },
    }),
    db
      .select(contextColumns)
      .from(submissions)
      .innerJoin(subjects, eq(submissions.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(eq(submissions.id, id)),
    db
      .select({ bytes: sum(submissionFiles.sizeBytes).mapWith(Number) })
      .from(submissionFiles)
      .where(eq(submissionFiles.submissionId, id)),
  ]);
  return submission && context ? { ...submission, context, totalBytes: size?.bytes ?? 0 } : null;
}

/** How many are waiting, for the admin overview and nav. */
export async function countSubmissions() {
  return db.$count(submissions);
}
