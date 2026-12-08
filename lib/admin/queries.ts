import "server-only";

import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { programs, subjects, universities } from "@/lib/db/schema";

/*
 * Admin reads: always fresh (no cache), may include drafts, and only
 * called after requireAdmin(). Same query rules as the public catalog:
 * a fixed number of queries per call and counts via db.$count (correlated
 * subqueries with table-qualified columns; see lib/catalog/queries.ts).
 */

export async function listUniversitiesForAdmin() {
  return db
    .select({
      id: universities.id,
      slug: universities.slug,
      name: universities.name,
      shortName: universities.shortName,
      location: universities.location,
      updatedAt: universities.updatedAt,
      programCount: db.$count(programs, eq(programs.universityId, universities.id)),
    })
    .from(universities)
    .orderBy(asc(universities.name));
}

export async function getUniversityForAdmin(id: string) {
  const [university, programRows] = await Promise.all([
    db.query.universities.findFirst({ where: eq(universities.id, id) }),
    db
      .select({
        id: programs.id,
        slug: programs.slug,
        name: programs.name,
        shortName: programs.shortName,
        level: programs.level,
        termSystem: programs.termSystem,
        termCount: programs.termCount,
        subjectCount: db.$count(subjects, eq(subjects.programId, programs.id)),
      })
      .from(programs)
      .where(eq(programs.universityId, id))
      .orderBy(asc(programs.level), asc(programs.name)),
  ]);
  return university ? { ...university, programs: programRows } : null;
}

export type AdminUniversity = NonNullable<Awaited<ReturnType<typeof getUniversityForAdmin>>>;

