import "server-only";

import { and, asc, desc, eq, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  programs,
  resourceFiles,
  resources,
  schoolClasses,
  subjects,
  universities,
} from "@/lib/db/schema";

/*
 * Admin reads for papers and notes. Subject context comes from many-to-one
 * joins (no row multiplication); file counts via db.$count.
 */

const contextColumns = {
  subject: { id: subjects.id, name: subjects.name, term: subjects.term },
  program: { id: programs.id, shortName: programs.shortName, name: programs.name, termSystem: programs.termSystem },
  university: { shortName: universities.shortName, name: universities.name },
  schoolClass: { id: schoolClasses.id, name: schoolClasses.name },
};

export type ResourceFilters = {
  status?: "draft" | "published";
  kind?: "question_paper" | "note";
  subjectId?: string;
};

export async function listResourcesForAdmin(filters: ResourceFilters = {}, limit = 200) {
  const conditions: SQL[] = [];
  if (filters.status) conditions.push(eq(resources.status, filters.status));
  if (filters.kind) conditions.push(eq(resources.kind, filters.kind));
  if (filters.subjectId) conditions.push(eq(resources.subjectId, filters.subjectId));

  return db
    .select({
      id: resources.id,
      title: resources.title,
      kind: resources.kind,
      status: resources.status,
      year: resources.year,
      unitNumber: resources.unitNumber,
      updatedAt: resources.updatedAt,
      fileCount: db.$count(resourceFiles, eq(resourceFiles.resourceId, resources.id)),
      ...contextColumns,
    })
    .from(resources)
    .innerJoin(subjects, eq(resources.subjectId, subjects.id))
    .leftJoin(programs, eq(subjects.programId, programs.id))
    .leftJoin(universities, eq(programs.universityId, universities.id))
    .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(resources.updatedAt))
    .limit(limit);
}

export type AdminResourceRow = Awaited<ReturnType<typeof listResourcesForAdmin>>[number];

export async function getResourceForAdmin(id: string) {
  const [resource, [context]] = await Promise.all([
    db.query.resources.findFirst({
      columns: { search: false },
      where: eq(resources.id, id),
      with: { files: { orderBy: asc(resourceFiles.position) } },
    }),
    db
      .select(contextColumns)
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(eq(resources.id, id)),
  ]);
  return resource && context ? { ...resource, context } : null;
}

/** Everything the upload picker needs, in three small queries. */
export async function getCatalogTree() {
  const [universityRows, classRows, subjectRows] = await Promise.all([
    db.query.universities.findMany({
      columns: { id: true, name: true, shortName: true },
      orderBy: asc(universities.name),
      with: {
        programs: {
          columns: { id: true, name: true, shortName: true, termSystem: true, termCount: true },
          orderBy: asc(programs.name),
        },
      },
    }),
    db
      .select({ id: schoolClasses.id, name: schoolClasses.name, grade: schoolClasses.grade })
      .from(schoolClasses)
      .orderBy(desc(schoolClasses.grade)),
    db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        programId: subjects.programId,
        term: subjects.term,
        classId: subjects.classId,
      })
      .from(subjects)
      .orderBy(asc(subjects.name)),
  ]);
  return { universities: universityRows, classes: classRows, subjects: subjectRows };
}

export type CatalogTree = Awaited<ReturnType<typeof getCatalogTree>>;
