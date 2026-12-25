import "server-only";

import { count, desc, eq, sql, sum } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { paperRequests, programs, schoolClasses, subjectPaperRequests, subjects, universities } from "@/lib/db/schema";
import { matchesSearch } from "@/lib/db/text-search";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin reads for "Request this paper" counts. A request is open while no
 * published question paper of its subject covers its year (a range counts
 * for each of its years). Filtered here at read time rather than deleted on
 * publish: every way a paper gets published (upload, bulk upload, approving a
 * submission, editing a year, publishing a draft) is covered without
 * touching each, and taking a paper down brings its requests back.
 *
 * A subject with no papers asks for "any year" (subject_paper_requests): open
 * while the subject has no published question paper at all. Both kinds are
 * listed together, a null year standing for "any year".
 */

const open = sql`not exists (
  select 1 from resources r
  where r.subject_id = ${paperRequests.subjectId}
    and r.kind = 'question_paper'
    and r.status = 'published'
    and ${paperRequests.year} between coalesce(r.year_from, r.year) and r.year
)`;

const openAnyYear = sql`not exists (
  select 1 from resources r
  where r.subject_id = ${subjectPaperRequests.subjectId}
    and r.kind = 'question_paper'
    and r.status = 'published'
)`;

/** Open requests of both kinds, as one list: subject, year (null: any year), count, last asked. */
function openRequests() {
  return db
    .select({
      subjectId: paperRequests.subjectId,
      year: sql<number | null>`${paperRequests.year}`.as("year"),
      count: paperRequests.count,
      lastRequestedAt: paperRequests.lastRequestedAt,
    })
    .from(paperRequests)
    .where(open)
    .unionAll(
      db
        .select({
          subjectId: subjectPaperRequests.subjectId,
          year: sql<number | null>`null::smallint`.as("year"),
          count: subjectPaperRequests.count,
          lastRequestedAt: subjectPaperRequests.lastRequestedAt,
        })
        .from(subjectPaperRequests)
        .where(openAnyYear),
    )
    .as("requested");
}

const none = sql`''::tsvector`;
const placeVectors = sql`${subjects.search}
  || coalesce(${programs.search}, ${none})
  || coalesce(${universities.search}, ${none})
  || coalesce(${schoolClasses.search}, ${none})`;

/** One page of open requests, most wanted first, with the total for the search. */
export async function listPaperRequestsForAdmin({
  q = "",
  page = 1,
  limit = PAGE_SIZE,
}: { q?: string; page?: number; limit?: number } = {}) {
  const requested = openRequests();
  const joined = <T extends PgSelect>(query: T) =>
    query
      .innerJoin(subjects, eq(requested.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(matchesSearch(placeVectors, q));

  const [rows, [total]] = await Promise.all([
    joined(
      db
        .select({
          /** Null: any year (the subject has no papers yet). */
          year: requested.year,
          count: requested.count,
          lastRequestedAt: requested.lastRequestedAt,
          subject: { id: subjects.id, name: subjects.name, term: subjects.term },
          program: { shortName: programs.shortName, name: programs.name, termSystem: programs.termSystem },
          university: { shortName: universities.shortName, name: universities.name },
          schoolClass: { name: schoolClasses.name },
        })
        .from(requested)
        .$dynamic(),
    )
      .orderBy(
        desc(requested.count),
        desc(requested.lastRequestedAt),
        sql`${requested.year} desc nulls last`,
        subjects.id,
      )
      .limit(limit)
      .offset(pageOffset(page, limit)),
    joined(db.select({ count: count() }).from(requested).$dynamic()),
  ]);
  return { rows, total: total?.count ?? 0 };
}

export type AdminPaperRequestRow = Awaited<ReturnType<typeof listPaperRequestsForAdmin>>["rows"][number];

/** Open requests: how many (subject-years and any-year subjects), and how many asks in all (for the overview). */
export async function countOpenPaperRequests() {
  const requested = openRequests();
  const [row] = await db.select({ requests: count(), asks: sum(requested.count).mapWith(Number) }).from(requested);
  return { requests: row?.requests ?? 0, asks: row?.asks ?? 0 };
}
