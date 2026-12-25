import "server-only";

import { and, asc, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  classStreams,
  programs,
  resources,
  schoolClasses,
  subjects,
  subjectStreams,
  universities,
  type ProgramLevel,
} from "@/lib/db/schema";
import { subjectStreamsVector } from "@/lib/catalog/stream-search";
import { matchesSearch } from "@/lib/db/text-search";
import { FILTER_PAGE_SIZE, type FilterOption, type FilterOptionsPage, PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin reads: always fresh (no cache), may include drafts, and only
 * called after requireAdmin(). Same query rules as the public catalog:
 * a fixed number of queries per call and counts via db.$count (correlated
 * subqueries with table-qualified columns; see lib/catalog/queries.ts).
 *
 * Lists are paginated on the server: each returns one page of rows plus the
 * total for its filters (two queries over the same joins), and searches use
 * the tables' generated `search` vectors ("every word as a prefix").
 */

export type Paged<T> = { rows: T[]; total: number };

const none = sql`''::tsvector`;

/** A row without its generated search vector (internal; never sent to the browser). */
function withoutSearch<T extends { search?: unknown }>(row: T): Omit<T, "search"> {
  const copy = { ...row };
  delete copy.search;
  return copy;
}

async function paged<T>(rows: Promise<T[]>, total: Promise<{ count: number }[]>): Promise<Paged<T>> {
  const [list, [counted]] = await Promise.all([rows, total]);
  return { rows: list, total: counted?.count ?? 0 };
}

// ---------------------------------------------------------------- universities

export async function listUniversitiesForAdmin({ q = "", page = 1 }: { q?: string; page?: number } = {}) {
  const where = matchesSearch(universities.search, q);
  return paged(
    db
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
      .where(where)
      .orderBy(asc(universities.name), asc(universities.id))
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db.select({ count: count() }).from(universities).where(where),
  );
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

// -------------------------------------------------------------------- programs

export type ProgramListFilters = {
  q?: string;
  universityId?: string | null;
  level?: ProgramLevel | null;
  page?: number;
};

export async function listProgramsForAdmin({ q = "", universityId, level, page = 1 }: ProgramListFilters = {}) {
  const where = and(
    matchesSearch(sql`${programs.search} || ${universities.search}`, q),
    universityId ? eq(programs.universityId, universityId) : undefined,
    level ? eq(programs.level, level) : undefined,
  );
  return paged(
    db
      .select({
        id: programs.id,
        name: programs.name,
        shortName: programs.shortName,
        level: programs.level,
        termSystem: programs.termSystem,
        termCount: programs.termCount,
        university: { id: universities.id, name: universities.name, shortName: universities.shortName },
        subjectCount: db.$count(subjects, eq(subjects.programId, programs.id)),
      })
      .from(programs)
      .innerJoin(universities, eq(universities.id, programs.universityId))
      .where(where)
      .orderBy(asc(universities.name), asc(programs.name), asc(programs.id))
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db
      .select({ count: count() })
      .from(programs)
      .innerJoin(universities, eq(universities.id, programs.universityId))
      .where(where),
  );
}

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
    ...withoutSearch(row.program),
    university: row.university,
    subjects: subjectRows.map((subject) => ({ ...subject, term: subject.term ?? 0 })),
  };
}

export type AdminProgram = NonNullable<Awaited<ReturnType<typeof getProgramForAdmin>>>;

// -------------------------------------------------------------- school classes

export async function listSchoolClassesForAdmin({ q = "", page = 1 }: { q?: string; page?: number } = {}) {
  const where = matchesSearch(schoolClasses.search, q);
  return paged(
    db
      .select({
        id: schoolClasses.id,
        slug: schoolClasses.slug,
        name: schoolClasses.name,
        grade: schoolClasses.grade,
        subjectCount: db.$count(subjects, eq(subjects.classId, schoolClasses.id)),
      })
      .from(schoolClasses)
      .where(where)
      .orderBy(desc(schoolClasses.grade))
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db.select({ count: count() }).from(schoolClasses).where(where),
  );
}

/** A class's streams in order, each with how many subjects it has. */
export function listClassStreams(classId: string) {
  return db
    .select({
      id: classStreams.id,
      slug: classStreams.slug,
      name: classStreams.name,
      subjectCount: db.$count(subjectStreams, eq(subjectStreams.streamId, classStreams.id)),
    })
    .from(classStreams)
    .where(eq(classStreams.classId, classId))
    .orderBy(asc(classStreams.position), asc(classStreams.name));
}

export type AdminClassStream = Awaited<ReturnType<typeof listClassStreams>>[number];

export async function getSchoolClassForAdmin(id: string) {
  const [schoolClass, subjectRows, streams, links] = await Promise.all([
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
    listClassStreams(id),
    db
      .select({ subjectId: subjectStreams.subjectId, streamId: subjectStreams.streamId })
      .from(subjectStreams)
      .where(eq(subjectStreams.classId, id)),
  ]);
  if (!schoolClass) return null;
  // Stream names per subject, in the streams' order.
  const streamIdsOf = Map.groupBy(links, (link) => link.subjectId);
  const subjectsWithStreams = subjectRows.map((subject) => {
    const ids = new Set((streamIdsOf.get(subject.id) ?? []).map((link) => link.streamId));
    return { ...subject, streams: streams.filter((stream) => ids.has(stream.id)).map((stream) => stream.name) };
  });
  return { ...schoolClass, subjects: subjectsWithStreams, streams };
}

export type AdminSchoolClass = NonNullable<Awaited<ReturnType<typeof getSchoolClassForAdmin>>>;

// -------------------------------------------------------------------- subjects

/** A subject's place joined in: program and university, or school class (many-to-one, no row multiplication). */
const subjectPlace = {
  program: {
    id: programs.id,
    name: programs.name,
    shortName: programs.shortName,
    termSystem: programs.termSystem,
  },
  university: { id: universities.id, name: universities.name, shortName: universities.shortName },
  schoolClass: { id: schoolClasses.id, name: schoolClasses.name },
};

const subjectVectors = sql`${subjects.search}
  || coalesce(${programs.search}, ${none})
  || coalesce(${universities.search}, ${none})
  || coalesce(${schoolClasses.search}, ${none})
  || ${subjectStreamsVector}`;

export type SubjectListFilters = {
  q?: string;
  /** university: subjects in a program; school: subjects in a class. */
  track?: "university" | "school" | null;
  programId?: string | null;
  classId?: string | null;
  /** Only subjects with nothing uploaded yet. */
  empty?: boolean;
  page?: number;
};

export async function listSubjectsForAdmin({
  q = "",
  track,
  programId,
  classId,
  empty = false,
  page = 1,
}: SubjectListFilters = {}) {
  const where = and(
    matchesSearch(subjectVectors, q),
    track === "university" ? isNotNull(subjects.programId) : undefined,
    track === "school" ? isNotNull(subjects.classId) : undefined,
    programId ? eq(subjects.programId, programId) : undefined,
    classId ? eq(subjects.classId, classId) : undefined,
    empty ? sql`not exists (select 1 from ${resources} where ${resources.subjectId} = ${subjects.id})` : undefined,
  );
  return paged(
    db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        term: subjects.term,
        ...subjectPlace,
        paperCount: db.$count(
          resources,
          and(eq(resources.subjectId, subjects.id), eq(resources.kind, "question_paper")),
        ),
        noteCount: db.$count(resources, and(eq(resources.subjectId, subjects.id), eq(resources.kind, "note"))),
      })
      .from(subjects)
      .leftJoin(programs, eq(programs.id, subjects.programId))
      .leftJoin(universities, eq(universities.id, programs.universityId))
      .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
      .where(where)
      .orderBy(
        asc(sql`coalesce(${universities.name}, '~')`),
        asc(programs.name),
        asc(subjects.term),
        desc(schoolClasses.grade),
        asc(subjects.name),
        asc(subjects.id),
      )
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db
      .select({ count: count() })
      .from(subjects)
      .leftJoin(programs, eq(programs.id, subjects.programId))
      .leftJoin(universities, eq(universities.id, programs.universityId))
      .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
      .where(where),
  );
}

export type AdminSubjectRow = Awaited<ReturnType<typeof listSubjectsForAdmin>>["rows"][number];

/**
 * Subjects for the upload picker: a search over the subject and its place
 * ("bca sem 1 micro"), or one subject by id. At most 12 rows.
 */
export async function findSubjectsForPicker({ q = "", id }: { q?: string; id?: string }) {
  const filter = id ? eq(subjects.id, id) : matchesSearch(subjectVectors, q);
  if (!filter) return [];
  return db
    .select({ id: subjects.id, name: subjects.name, code: subjects.code, term: subjects.term, ...subjectPlace })
    .from(subjects)
    .leftJoin(programs, eq(programs.id, subjects.programId))
    .leftJoin(universities, eq(universities.id, programs.universityId))
    .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
    .where(filter)
    .orderBy(asc(subjects.name), asc(subjects.id))
    .limit(12);
}

/** The subjects that got uploads most recently, for the picker's starting list. */
export async function listRecentlyUsedSubjects(limit = 6) {
  const latest = db
    .select({ subjectId: resources.subjectId, at: sql<Date>`max(${resources.createdAt})`.as("at") })
    .from(resources)
    .groupBy(resources.subjectId)
    .as("latest");
  return db
    .select({ id: subjects.id, name: subjects.name, code: subjects.code, term: subjects.term, ...subjectPlace })
    .from(latest)
    .innerJoin(subjects, eq(subjects.id, latest.subjectId))
    .leftJoin(programs, eq(programs.id, subjects.programId))
    .leftJoin(universities, eq(universities.id, programs.universityId))
    .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
    .orderBy(desc(latest.at))
    .limit(limit);
}

export type PickerSubject = Awaited<ReturnType<typeof findSubjectsForPicker>>[number];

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
  // A class subject's choice of streams, and the class's streams to choose from.
  const [streams, picked] =
    parent.kind === "class"
      ? await Promise.all([
          listClassStreams(parent.schoolClass.id),
          db.select({ id: subjectStreams.streamId }).from(subjectStreams).where(eq(subjectStreams.subjectId, id)),
        ])
      : [[], []];
  return { ...withoutSearch(row.subject), parent, streams, streamIds: picked.map((link) => link.id) };
}

export type AdminSubject = NonNullable<Awaited<ReturnType<typeof getSubjectForAdmin>>>;

// -------------------------------------------------------------------- overview

/**
 * The overview's numbers in one query: catalog size, published and draft
 * uploads, views, and the gaps worth filling (subjects with nothing uploaded,
 * programs with no subjects).
 */
export async function getAdminOverview() {
  const [row] = await db.execute<{
    universities: number;
    programs: number;
    classes: number;
    subjects: number;
    papers: number;
    notes: number;
    drafts: number;
    views: number;
    downloads: number;
    emptySubjects: number;
    emptyPrograms: number;
  }>(sql`
    select
      (select count(*) from ${universities})::int as "universities",
      (select count(*) from ${programs})::int as "programs",
      (select count(*) from ${schoolClasses})::int as "classes",
      (select count(*) from ${subjects})::int as "subjects",
      r.papers::int as "papers",
      r.notes::int as "notes",
      r.drafts::int as "drafts",
      r.views::int as "views",
      r.downloads::int as "downloads",
      (select count(*) from ${subjects} s where not exists (select 1 from ${resources} r where r.subject_id = s.id))::int as "emptySubjects",
      (select count(*) from ${programs} p where not exists (select 1 from ${subjects} s where s.program_id = p.id))::int as "emptyPrograms"
    -- The resources figures in one pass over the table.
    from (
      select
        count(*) filter (where ${resources.status} = 'published' and ${resources.kind} = 'question_paper') as papers,
        count(*) filter (where ${resources.status} = 'published' and ${resources.kind} = 'note') as notes,
        count(*) filter (where ${resources.status} = 'draft') as drafts,
        coalesce(sum(${resources.viewCount}), 0) as views,
        coalesce(sum(${resources.downloadCount}), 0) as downloads
      from ${resources}
    ) r
  `);
  return row;
}

/** Programs that have no subjects yet (the overview's to-do list). */
export async function listEmptyPrograms(limit = 5) {
  return db
    .select({
      id: programs.id,
      name: programs.name,
      shortName: programs.shortName,
      university: { name: universities.name, shortName: universities.shortName },
    })
    .from(programs)
    .innerJoin(universities, eq(universities.id, programs.universityId))
    .where(isNull(sql`(select 1 from ${subjects} where ${subjects.programId} = ${programs.id} limit 1)`))
    .orderBy(asc(universities.name), asc(programs.name))
    .limit(limit);
}

// -------------------------------------------------------------- filter options

/** What a list's searchable filter dropdown picks from. */
export type FilterSource = "universities" | "programs" | "classes";
export const filterSources: FilterSource[] = ["universities", "programs", "classes"];

/**
 * One page of options for a filter dropdown, searched on the server, so a
 * long catalog never loads whole. Asks for one extra row to tell whether
 * another page follows.
 */
export async function findFilterOptions(
  source: FilterSource,
  { q = "", page = 1 }: { q?: string; page?: number },
): Promise<FilterOptionsPage> {
  const limit = FILTER_PAGE_SIZE + 1;
  const offset = (page - 1) * FILTER_PAGE_SIZE;
  let rows: FilterOption[];

  if (source === "universities") {
    rows = await db
      .select({ value: universities.id, label: universities.name, detail: universities.shortName })
      .from(universities)
      .where(matchesSearch(universities.search, q))
      .orderBy(asc(universities.name), asc(universities.id))
      .limit(limit)
      .offset(offset);
  } else if (source === "programs") {
    rows = await db
      .select({
        value: programs.id,
        label: sql<string>`coalesce(${programs.shortName}, ${programs.name})`,
        detail: sql<string>`coalesce(${universities.shortName}, ${universities.name})`,
      })
      .from(programs)
      .innerJoin(universities, eq(universities.id, programs.universityId))
      .where(matchesSearch(sql`${programs.search} || ${universities.search}`, q))
      .orderBy(asc(universities.name), asc(programs.name), asc(programs.id))
      .limit(limit)
      .offset(offset);
  } else {
    rows = await db
      .select({
        value: schoolClasses.id,
        label: schoolClasses.name,
        detail: sql<string>`'Grade ' || ${schoolClasses.grade}`,
      })
      .from(schoolClasses)
      .where(matchesSearch(schoolClasses.search, q))
      .orderBy(desc(schoolClasses.grade), asc(schoolClasses.id))
      .limit(limit)
      .offset(offset);
  }

  return {
    options: rows.slice(0, FILTER_PAGE_SIZE),
    nextPage: rows.length > FILTER_PAGE_SIZE ? page + 1 : null,
  };
}

/** The label of the option a filter has picked (from the URL), so the closed dropdown can show it. */
export async function getFilterOptionLabel(source: FilterSource, id: string | null): Promise<string | null> {
  if (!id) return null;
  if (source === "universities") {
    const [row] = await db.select({ label: universities.name }).from(universities).where(eq(universities.id, id));
    return row?.label ?? null;
  }
  if (source === "programs") {
    const [row] = await db
      .select({
        label: sql<string>`coalesce(${programs.shortName}, ${programs.name}) || ' · ' || coalesce(${universities.shortName}, ${universities.name})`,
      })
      .from(programs)
      .innerJoin(universities, eq(universities.id, programs.universityId))
      .where(eq(programs.id, id));
    return row?.label ?? null;
  }
  const [row] = await db.select({ label: schoolClasses.name }).from(schoolClasses).where(eq(schoolClasses.id, id));
  return row?.label ?? null;
}
