import "server-only";

import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import {
  programs,
  resourceFiles,
  type ResourceKind,
  resources,
  schoolClasses,
  subjects,
  universities,
} from "@/lib/db/schema";
import { resourceOrder } from "@/lib/catalog/resource-order";
import { matchesSearch } from "@/lib/db/text-search";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin reads for papers and notes. Subject context comes from many-to-one
 * joins (no row multiplication); file counts via db.$count.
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

export type ResourceFilters = {
  q?: string;
  status?: "draft" | "published" | null;
  kind?: ResourceKind | null;
  subjectId?: string;
  page?: number;
  /** Rows per page (the overview shows a few). */
  limit?: number;
};

const none = sql`''::tsvector`;
const resourceVectors = sql`${resources.search}
  || ${subjects.search}
  || coalesce(${programs.search}, ${none})
  || coalesce(${universities.search}, ${none})
  || coalesce(${schoolClasses.search}, ${none})`;

/**
 * One page of papers and notes, most recently changed first, with the total for the filters. `withTotal: false` skips
 * the count (the overview's recent list shows no total).
 */
export async function listResourcesForAdmin(
  { q = "", status, kind, subjectId, page = 1, limit = PAGE_SIZE }: ResourceFilters = {},
  { withTotal = true }: { withTotal?: boolean } = {},
) {
  const where = and(
    matchesSearch(resourceVectors, q),
    status ? eq(resources.status, status) : undefined,
    kind ? eq(resources.kind, kind) : undefined,
    subjectId ? eq(resources.subjectId, subjectId) : undefined,
  );
  const joined = <T extends PgSelect>(query: T) =>
    query
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(where);

  const [rows, [total]] = await Promise.all([
    joined(
      db
        .select({
          id: resources.id,
          title: resources.title,
          kind: resources.kind,
          status: resources.status,
          year: resources.year,
          unitNumber: resources.unitNumber,
          viewCount: resources.viewCount,
          updatedAt: resources.updatedAt,
          fileCount: db.$count(resourceFiles, eq(resourceFiles.resourceId, resources.id)),
          ...contextColumns,
        })
        .from(resources)
        .$dynamic(),
    )
      .orderBy(desc(resources.updatedAt), asc(resources.id))
      .limit(limit)
      .offset(pageOffset(page, limit)),
    withTotal ? joined(db.select({ count: count() }).from(resources).$dynamic()) : [],
  ]);
  return { rows, total: total?.count ?? 0 };
}

export type AdminResourceRow = Awaited<ReturnType<typeof listResourcesForAdmin>>["rows"][number];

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

/** A subject's papers, notes and syllabi in their order on the site, drafts included (for dragging). */
export async function listResourceOrder(subjectId: string) {
  const rows = await db
    .select({
      id: resources.id,
      title: resources.title,
      kind: resources.kind,
      status: resources.status,
      year: resources.year,
      yearFrom: resources.yearFrom,
      examLabel: resources.examLabel,
      unitNumber: resources.unitNumber,
    })
    .from(resources)
    .where(eq(resources.subjectId, subjectId))
    .orderBy(...resourceOrder);
  return {
    question_paper: rows.filter((row) => row.kind === "question_paper"),
    note: rows.filter((row) => row.kind === "note"),
    syllabus: rows.filter((row) => row.kind === "syllabus"),
  } satisfies Record<ResourceKind, typeof rows>;
}

export type ResourceOrderRow = Awaited<ReturnType<typeof listResourceOrder>>["note"][number];
