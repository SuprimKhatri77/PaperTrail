import "server-only";

import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { programs, resources, schoolClasses, subjects, universities } from "@/lib/db/schema";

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
    db.query.universities.findFirst({ columns: { search: false }, where: eq(universities.id, id) }),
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


export async function getProgramForAdmin(id: string) {
  const [[row], subjectRows] = await Promise.all([
    db
      .select({
        program: programs,
        university: { id: universities.id, slug: universities.slug, name: universities.name },
      })
      .from(programs)
      .innerJoin(universities, eq(universities.id, programs.universityId))
      .where(eq(programs.id, id)),
    db
      .select({
        id: subjects.id,
        slug: subjects.slug,
        name: subjects.name,
        code: subjects.code,
        // Subjects in a program always have a term (see subjects_single_parent).
        term: subjects.term,
        resourceCount: db.$count(resources, eq(resources.subjectId, subjects.id)),
      })
      .from(subjects)
      .where(eq(subjects.programId, id))
      .orderBy(asc(subjects.term), asc(subjects.name)),
  ]);
  if (!row) return null;
  return {
    ...row.program,
    university: row.university,
    subjects: subjectRows.map((subject) => ({ ...subject, term: subject.term ?? 0 })),
  };
}

export type AdminProgram = NonNullable<Awaited<ReturnType<typeof getProgramForAdmin>>>;

export async function listSchoolClassesForAdmin() {
  return db
    .select({
      id: schoolClasses.id,
      slug: schoolClasses.slug,
      name: schoolClasses.name,
      grade: schoolClasses.grade,
      subjectCount: db.$count(subjects, eq(subjects.classId, schoolClasses.id)),
    })
    .from(schoolClasses)
    .orderBy(desc(schoolClasses.grade));
}

export async function getSchoolClassForAdmin(id: string) {
  const [schoolClass, subjectRows] = await Promise.all([
    db.query.schoolClasses.findFirst({ columns: { search: false }, where: eq(schoolClasses.id, id) }),
    db
      .select({
        id: subjects.id,
        slug: subjects.slug,
        name: subjects.name,
        code: subjects.code,
        resourceCount: db.$count(resources, eq(resources.subjectId, subjects.id)),
      })
      .from(subjects)
      .where(eq(subjects.classId, id))
      .orderBy(asc(subjects.name)),
  ]);
  return schoolClass ? { ...schoolClass, subjects: subjectRows } : null;
}

export type AdminSchoolClass = NonNullable<Awaited<ReturnType<typeof getSchoolClassForAdmin>>>;

export async function getSubjectForAdmin(id: string) {
  const [row] = await db
    .select({
      subject: subjects,
      program: {
        id: programs.id,
        name: programs.name,
        shortName: programs.shortName,
        slug: programs.slug,
        termSystem: programs.termSystem,
        termCount: programs.termCount,
      },
      university: { id: universities.id, name: universities.name, slug: universities.slug },
      schoolClass: { id: schoolClasses.id, name: schoolClasses.name, slug: schoolClasses.slug },
    })
    .from(subjects)
    .leftJoin(programs, eq(programs.id, subjects.programId))
    .leftJoin(universities, eq(universities.id, programs.universityId))
    .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
    .where(eq(subjects.id, id));
  if (!row) return null;

  const parent =
    row.program && row.university
      ? ({ kind: "program", program: row.program, university: row.university } as const)
      : row.schoolClass
        ? ({ kind: "class", schoolClass: row.schoolClass } as const)
        : null;
  // The single-parent check constraint makes this unreachable.
  if (!parent) return null;
  return { ...row.subject, parent };
}

export type AdminSubject = NonNullable<Awaited<ReturnType<typeof getSubjectForAdmin>>>;
