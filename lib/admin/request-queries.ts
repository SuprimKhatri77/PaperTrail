import "server-only";

import { and, count, desc, eq, sql, sum } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { paperRequests, programs, schoolClasses, subjects, universities } from "@/lib/db/schema";
import { matchesSearch } from "@/lib/db/text-search";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin reads for "Request this paper" counts. A request is open while no
 * published question paper of its subject covers its year (a range counts
 * for each of its years). Filtered here at read time rather than deleted on
 * publish: every way a paper gets published (upload, bulk upload, approving a
 * submission, editing a year, publishing a draft) is covered without
 * touching each, and taking a paper down brings its requests back.
 */

const open = sql`not exists (
  select 1 from resources r
  where r.subject_id = ${paperRequests.subjectId}
    and r.kind = 'question_paper'
    and r.status = 'published'
    and ${paperRequests.year} between coalesce(r.year_from, r.year) and r.year
)`;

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
  const joined = <T extends PgSelect>(query: T) =>
    query
      .innerJoin(subjects, eq(paperRequests.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(and(open, matchesSearch(placeVectors, q)));

  const [rows, [total]] = await Promise.all([
    joined(
      db
        .select({
          year: paperRequests.year,
          count: paperRequests.count,
          lastRequestedAt: paperRequests.lastRequestedAt,
          subject: { id: subjects.id, name: subjects.name, term: subjects.term },
          program: { shortName: programs.shortName, name: programs.name, termSystem: programs.termSystem },
          university: { shortName: universities.shortName, name: universities.name },
          schoolClass: { name: schoolClasses.name },
        })
        .from(paperRequests)
        .$dynamic(),
    )
      .orderBy(desc(paperRequests.count), desc(paperRequests.lastRequestedAt), desc(paperRequests.year))
      .limit(limit)
      .offset(pageOffset(page, limit)),
    joined(db.select({ count: count() }).from(paperRequests).$dynamic()),
  ]);
  return { rows, total: total?.count ?? 0 };
}

export type AdminPaperRequestRow = Awaited<ReturnType<typeof listPaperRequestsForAdmin>>["rows"][number];

/** Open requests: how many subject-years, and how many asks in all (for the overview). */
export async function countOpenPaperRequests() {
  const [row] = await db
    .select({ years: count(), asks: sum(paperRequests.count).mapWith(Number) })
    .from(paperRequests)
    .where(open);
  return { years: row?.years ?? 0, asks: row?.asks ?? 0 };
}
