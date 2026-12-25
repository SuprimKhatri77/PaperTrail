import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  isNotNull,
  notExists,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { alias, union } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import {
  classStreams,
  programs,
  resourceFiles,
  resources,
  resourceSlugRedirects,
  schoolClasses,
  subjectQuestions,
  subjectQuestionSources,
  subjects,
  subjectSlugRedirects,
  subjectStreams,
  universities,
} from "@/lib/db/schema";
import { matchesSearch } from "@/lib/db/text-search";
import { FILTER_PAGE_SIZE, type FilterOptionsPage, PAGE_SIZE, pageOffset } from "@/lib/list-params";
import { CATALOG_TAG } from "./cache";
import { missingPaperYears } from "./missing-years";
import { publishedQuestionsOf, REPEATED_MIN_EXAMS } from "./questions";
import { resourceOrder } from "./resource-order";
import { EXPLORE_PAGE_SIZE, type ExploreFilters, type ExploreWhere } from "./explore";
import { resourceHref, subjectHref, subjectPathOf } from "./paths";
import { parseTermSlug } from "./terms";

/*
 * Public catalog reads. Everything here is shared across visitors, cached in
 * Redis ('use cache: remote') and invalidated by updateTag(CATALOG_TAG) after
 * any admin write. Only published resources are visible.
 *
 * Query shape rules:
 * - A fixed number of queries per call, never one per row (no N+1).
 * - Joins only follow many-to-one links (subject → program → university), so
 *   rows never multiply. One-to-many data comes either from the relational
 *   builder (a single query with JSON aggregation per parent) or from
 *   correlated count subqueries that use resources_subject_kind_status_idx.
 */

const published = sql`${resources.status} = 'published'`;

/**
 * Count of published resources of one kind for the outer subjects row.
 * db.$count always qualifies columns with their table; a hand-written
 * subquery does not when the outer query has a single table, which would
 * silently compare against the inner table's columns.
 */
function publishedCount(kind: "question_paper" | "note") {
  return db.$count(
    resources,
    and(eq(resources.subjectId, subjects.id), eq(resources.kind, kind), eq(resources.status, "published")),
  );
}

/**
 * Published papers and notes under each university, and each school class. A
 * place with none is listed after the ones with some and labelled "No papers
 * yet" (it stays reachable: students can send papers for it).
 */
// Written out by hand: inside db.query Drizzle qualifies every column with the
// outer table's alias, and in a one-table select it leaves the outer column
// unqualified (ambiguous here). The outer table's own name works in both.
const universityItems = sql<number>`(
  select count(*) from resources r
  join subjects s on s.id = r.subject_id
  join programs p on p.id = s.program_id
  where p.university_id = "universities"."id" and r.status = 'published'
)::int`;
const classItems = sql<number>`(
  select count(*) from resources r
  join subjects s on s.id = r.subject_id
  where s.class_id = "school_classes"."id" and r.status = 'published'
)::int`;
/** Places with papers first. */
const universityOrder = [sql`${universityItems} = 0`, asc(universities.name)];
const classOrder = [sql`${classItems} = 0`, desc(schoolClasses.grade)];

const subjectSummaryColumns = {
  id: subjects.id,
  slug: subjects.slug,
  name: subjects.name,
  code: subjects.code,
  term: subjects.term,
  paperCount: publishedCount("question_paper"),
  noteCount: publishedCount("note"),
};

export async function listUniversities() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return db.query.universities.findMany({
    columns: { id: true, slug: true, name: true, shortName: true, location: true },
    extras: { items: universityItems.as("items") },
    orderBy: universityOrder,
    with: {
      programs: {
        columns: {
          id: true,
          slug: true,
          name: true,
          shortName: true,
          level: true,
          termSystem: true,
          termCount: true,
        },
        orderBy: asc(programs.name),
      },
    },
  });
}

/**
 * How many subjects each program term and each class has, for the sidebar
 * tree: it shows a toggle (and loading rows) only where there are subjects,
 * and loads the subjects themselves when a branch opens.
 */
export async function listSubjectCounts() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return db
    .select({
      programId: subjects.programId,
      term: subjects.term,
      classId: subjects.classId,
      count: count(),
    })
    .from(subjects)
    .groupBy(subjects.programId, subjects.term, subjects.classId);
}

export type PlaceCounts = { subjects: number; papers: number; notes: number; views: number };

/**
 * Subjects, published papers and notes, and views for every program and
 * class, keyed by id. One grouped query; pages sum them as they need.
 */
export async function getCatalogCounts() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const rows = await db
    .select({
      programId: subjects.programId,
      classId: subjects.classId,
      subjects: sql<number>`count(distinct ${subjects.id})::int`,
      papers: count(sql`case when ${resources.kind} = 'question_paper' then 1 end`),
      notes: count(sql`case when ${resources.kind} = 'note' then 1 end`),
      views: sql<number>`coalesce(sum(${resources.viewCount}), 0)::int`,
    })
    .from(subjects)
    .leftJoin(resources, and(eq(resources.subjectId, subjects.id), published))
    .groupBy(subjects.programId, subjects.classId);

  const programs: Record<string, PlaceCounts> = {};
  const classes: Record<string, PlaceCounts> = {};
  for (const { programId, classId, ...counts } of rows) {
    if (programId) programs[programId] = counts;
    else if (classId) classes[classId] = counts;
  }
  return { programs, classes };
}

export const noCounts: PlaceCounts = { subjects: 0, papers: 0, notes: 0, views: 0 };

/** Adds up counts (e.g. every program of a university). */
export function sumCounts(list: (PlaceCounts | undefined)[]): PlaceCounts {
  return list.reduce<PlaceCounts>(
    (total, counts) =>
      counts
        ? {
            subjects: total.subjects + counts.subjects,
            papers: total.papers + counts.papers,
            notes: total.notes + counts.notes,
            views: total.views + counts.views,
          }
        : total,
    noCounts,
  );
}

export async function getUniversity(slug: string) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const university = await db.query.universities.findFirst({
    columns: { search: false },
    where: eq(universities.slug, slug),
    with: {
      programs: {
        columns: {
          id: true,
          slug: true,
          name: true,
          shortName: true,
          level: true,
          termSystem: true,
          termCount: true,
          description: true,
        },
        orderBy: [asc(programs.level), asc(programs.name)],
      },
    },
  });
  return university ?? null;
}

export async function getProgram(universitySlug: string, programSlug: string) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const matchesProgram = and(eq(universities.slug, universitySlug), eq(programs.slug, programSlug));

  // Both lookups filter by the slugs, so they run in parallel.
  const [programRows, subjectRows] = await Promise.all([
    db
      .select({
        id: programs.id,
        slug: programs.slug,
        name: programs.name,
        shortName: programs.shortName,
        level: programs.level,
        termSystem: programs.termSystem,
        termCount: programs.termCount,
        description: programs.description,
        university: {
          id: universities.id,
          slug: universities.slug,
          name: universities.name,
          shortName: universities.shortName,
        },
      })
      .from(programs)
      .innerJoin(universities, eq(programs.universityId, universities.id))
      .where(matchesProgram)
      .limit(1),
    db
      .select(subjectSummaryColumns)
      .from(subjects)
      .innerJoin(programs, eq(subjects.programId, programs.id))
      .innerJoin(universities, eq(programs.universityId, universities.id))
      .where(matchesProgram)
      .orderBy(asc(subjects.term), asc(subjects.name)),
  ]);

  const program = programRows[0];
  if (!program) return null;
  return { ...program, subjects: subjectRows };
}

export async function listSchoolClasses() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return db
    .select({
      id: schoolClasses.id,
      slug: schoolClasses.slug,
      name: schoolClasses.name,
      grade: schoolClasses.grade,
      subjectCount: db.$count(subjects, eq(subjects.classId, schoolClasses.id)),
      items: classItems,
    })
    .from(schoolClasses)
    .orderBy(...classOrder);
}

export async function getSchoolClass(slug: string) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const [classRows, subjectRows, streams, links] = await Promise.all([
    db
      .select({
        id: schoolClasses.id,
        slug: schoolClasses.slug,
        name: schoolClasses.name,
        grade: schoolClasses.grade,
        description: schoolClasses.description,
      })
      .from(schoolClasses)
      .where(eq(schoolClasses.slug, slug))
      .limit(1),
    db
      .select(subjectSummaryColumns)
      .from(subjects)
      .innerJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(eq(schoolClasses.slug, slug))
      .orderBy(asc(subjects.name)),
    db
      .select({ id: classStreams.id, slug: classStreams.slug, name: classStreams.name })
      .from(classStreams)
      .innerJoin(schoolClasses, eq(classStreams.classId, schoolClasses.id))
      .where(eq(schoolClasses.slug, slug))
      .orderBy(asc(classStreams.position), asc(classStreams.name)),
    db
      .select({ subjectId: subjectStreams.subjectId, streamId: subjectStreams.streamId })
      .from(subjectStreams)
      .innerJoin(schoolClasses, eq(subjectStreams.classId, schoolClasses.id))
      .where(eq(schoolClasses.slug, slug)),
  ]);

  const schoolClass = classRows[0];
  if (!schoolClass) return null;
  // Each subject's streams; none means common to all of the class's streams.
  const linksOf = Map.groupBy(links, (link) => link.subjectId);
  return {
    ...schoolClass,
    streams,
    subjects: subjectRows.map((subject) => ({
      ...subject,
      streamIds: (linksOf.get(subject.id) ?? []).map((link) => link.streamId),
    })),
  };
}

/**
 * A class subject's stream names, in the class's order; `common` when the
 * class has streams and the subject is in none of them.
 */
async function subjectStreamsOf(subjectId: string, classId: string) {
  const rows = await db
    .select({ name: classStreams.name, linked: sql<boolean>`${subjectStreams.subjectId} is not null` })
    .from(classStreams)
    .leftJoin(
      subjectStreams,
      and(eq(subjectStreams.streamId, classStreams.id), eq(subjectStreams.subjectId, subjectId)),
    )
    .where(eq(classStreams.classId, classId))
    .orderBy(asc(classStreams.position), asc(classStreams.name));
  const names = rows.filter((row) => row.linked).map((row) => row.name);
  return { names, common: rows.length > 0 && names.length === 0 };
}

export type SubjectPath =
  | {
      kind: "program";
      university: string;
      program: string;
      term: string;
      subject: string;
    }
  | { kind: "class"; schoolClass: string; subject: string };

const subjectContextColumns = {
  id: subjects.id,
  slug: subjects.slug,
  name: subjects.name,
  code: subjects.code,
  description: subjects.description,
  term: subjects.term,
};

/** Finds a subject by its URL path, with its parents. One query. */
async function findSubject(path: SubjectPath) {
  if (path.kind === "class") {
    const [row] = await db
      .select({
        ...subjectContextColumns,
        schoolClass: {
          id: schoolClasses.id,
          slug: schoolClasses.slug,
          name: schoolClasses.name,
          grade: schoolClasses.grade,
        },
      })
      .from(subjects)
      .innerJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(and(eq(schoolClasses.slug, path.schoolClass), eq(subjects.slug, path.subject)))
      .limit(1);
    return row ? { ...row, parent: "class" as const } : null;
  }

  // The term slug's number narrows the query; its prefix is checked against
  // the program's term system below (semester-1 vs year-1).
  const termNumber = Number(/-(\d{1,2})$/.exec(path.term)?.[1]);
  if (!Number.isInteger(termNumber)) return null;

  const [row] = await db
    .select({
      ...subjectContextColumns,
      program: {
        id: programs.id,
        slug: programs.slug,
        name: programs.name,
        shortName: programs.shortName,
        termSystem: programs.termSystem,
        termCount: programs.termCount,
      },
      university: {
        id: universities.id,
        slug: universities.slug,
        name: universities.name,
        shortName: universities.shortName,
      },
    })
    .from(subjects)
    .innerJoin(programs, eq(subjects.programId, programs.id))
    .innerJoin(universities, eq(programs.universityId, universities.id))
    .where(
      and(
        eq(universities.slug, path.university),
        eq(programs.slug, path.program),
        eq(subjects.term, termNumber),
        eq(subjects.slug, path.subject),
      ),
    )
    .limit(1);

  if (!row) return null;
  if (parseTermSlug(row.program.termSystem, row.program.termCount, path.term) === null) {
    return null;
  }
  return { ...row, parent: "program" as const };
}

const resourceListColumns = {
  id: true,
  slug: true,
  kind: true,
  title: true,
  description: true,
  year: true,
  yearFrom: true,
  examLabel: true,
  unitNumber: true,
  unitTitle: true,
  publishedAt: true,
  viewCount: true,
  downloadCount: true,
} as const;

const fileColumns = {
  id: true,
  position: true,
  kind: true,
  url: true,
  name: true,
  mimeType: true,
  sizeBytes: true,
  width: true,
  height: true,
  pageCount: true,
} as const;

const fileSelection = {
  id: resourceFiles.id,
  position: resourceFiles.position,
  kind: resourceFiles.kind,
  url: resourceFiles.url,
  name: resourceFiles.name,
  mimeType: resourceFiles.mimeType,
  sizeBytes: resourceFiles.sizeBytes,
  width: resourceFiles.width,
  height: resourceFiles.height,
  pageCount: resourceFiles.pageCount,
};

/** A subject with all its published papers, notes and syllabi (and their files). */
export async function getSubject(path: SubjectPath) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const subject = await findSubject(path);
  if (!subject) return null;

  const [items, streams, questions] = await Promise.all([
    db.query.resources.findMany({
      columns: resourceListColumns,
      where: and(eq(resources.subjectId, subject.id), published),
      // The admin's order for each kind, then notes by unit, papers and syllabi newest year first.
      orderBy: resourceOrder,
      with: {
        files: { columns: fileColumns, orderBy: asc(resourceFiles.position) },
      },
    }),
    subject.parent === "class" ? subjectStreamsOf(subject.id, subject.schoolClass.id) : null,
    publishedQuestionsOf(subject.id),
  ]);

  const papers = items.filter((item) => item.kind === "question_paper");
  return {
    ...subject,
    /** Class subjects in a class with streams: which ones (or common to all); otherwise null. */
    streams: streams && (streams.names.length > 0 || streams.common) ? streams : null,
    papers,
    notes: items.filter((item) => item.kind === "note"),
    syllabi: items.filter((item) => item.kind === "syllabus"),
    /** Published questions: repeated ones asked in 2+ exams (most asked first), then practice ones. */
    questions,
    // Read here, inside the cache, so the page stays prerendered: "this year"
    // is as old as the cache entry (an hour at most).
    missingPaperYears: missingPaperYears(papers, new Date().getFullYear()),
  };
}

/** One published resource, its files and its subject context. */
export async function getResource(path: SubjectPath, resourceSlug: string) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const subject = await findSubject(path);
  if (!subject) return null;

  const resource = await db.query.resources.findFirst({
    columns: resourceListColumns,
    where: and(eq(resources.subjectId, subject.id), eq(resources.slug, resourceSlug), published),
    with: {
      files: { columns: fileColumns, orderBy: asc(resourceFiles.position) },
    },
  });

  return resource ? { ...resource, subject } : null;
}

/**
 * Where a paper or note now lives, when `resourceSlug` is one of its old
 * addresses under this subject (its slug was changed, or it moved to another
 * subject). Null when nothing moved from there, or it is no longer published.
 */
export async function findMovedResource(path: SubjectPath, resourceSlug: string) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const subject = await findSubject(path);
  if (!subject) return null;
  const [row] = await resourcesWithPlace()
    .innerJoin(resourceSlugRedirects, eq(resourceSlugRedirects.resourceId, resources.id))
    .where(
      and(eq(resourceSlugRedirects.subjectId, subject.id), eq(resourceSlugRedirects.slug, resourceSlug), published),
    )
    .limit(1);
  const target = row ? subjectPathOf(row) : null;
  return target ? resourceHref(target, row.slug) : null;
}

/**
 * Where a subject now lives, when this path is one of its old addresses (its
 * slug or term was changed): the same program, any term, or the same class.
 * Null when a subject lives at this path, or nothing moved from there.
 */
export async function findMovedSubject(path: SubjectPath) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  if (await findSubject(path)) return null;
  const termNumber = path.kind === "program" ? Number(/-(\d{1,2})$/.exec(path.term)?.[1]) : null;
  if (path.kind === "program" && !Number.isInteger(termNumber)) return null;

  const [row] = await db
    .select({
      subject: { slug: subjects.slug, term: subjects.term },
      program: { slug: programs.slug, termSystem: programs.termSystem, termCount: programs.termCount },
      university: { slug: universities.slug },
      schoolClass: { slug: schoolClasses.slug },
    })
    .from(subjectSlugRedirects)
    .innerJoin(subjects, eq(subjectSlugRedirects.subjectId, subjects.id))
    .leftJoin(programs, eq(subjects.programId, programs.id))
    .leftJoin(universities, eq(programs.universityId, universities.id))
    .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
    .where(
      and(
        eq(subjectSlugRedirects.slug, path.subject),
        path.kind === "class"
          ? eq(schoolClasses.slug, path.schoolClass)
          : and(eq(universities.slug, path.university), eq(programs.slug, path.program)),
      ),
    )
    // Two subjects of a program can share an old slug from different terms: the URL's term picks one.
    .orderBy(
      ...(termNumber === null ? [] : [desc(sql`${subjects.term} = ${termNumber}`)]),
      desc(subjectSlugRedirects.createdAt),
    )
    .limit(1);
  if (!row) return null;
  // The old URL's term must be one the program has (semester-3, not year-3).
  if (path.kind === "program" && row.program) {
    if (parseTermSlug(row.program.termSystem, row.program.termCount, path.term) === null) return null;
  }
  const target = subjectPathOf(row);
  return target ? subjectHref(target) : null;
}

/** Latest published resources across the catalog, with where they belong. */
export async function listRecentResources(limit = 8) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return resourcesWithPlace().where(published).orderBy(desc(resources.publishedAt)).limit(limit);
}

/** Resources with where they belong (subject → program → university, or class). */
function resourcesWithPlace() {
  return db
    .select({
      id: resources.id,
      slug: resources.slug,
      kind: resources.kind,
      title: resources.title,
      year: resources.year,
      yearFrom: resources.yearFrom,
      publishedAt: resources.publishedAt,
      viewCount: resources.viewCount,
      downloadCount: resources.downloadCount,
      subject: {
        slug: subjects.slug,
        name: subjects.name,
        term: subjects.term,
      },
      program: {
        slug: programs.slug,
        shortName: programs.shortName,
        name: programs.name,
        termSystem: programs.termSystem,
      },
      university: { slug: universities.slug, shortName: universities.shortName },
      schoolClass: { slug: schoolClasses.slug, name: schoolClasses.name },
    })
    .from(resources)
    .innerJoin(subjects, eq(resources.subjectId, subjects.id))
    .leftJoin(programs, eq(subjects.programId, programs.id))
    .leftJoin(universities, eq(programs.universityId, universities.id))
    .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
    .$dynamic();
}

/**
 * Everything the overview dashboard shows, in one cached call (seven queries
 * in parallel). Counters (views, downloads) are as fresh as the catalog
 * cache: at most a day old, or as of the last admin write.
 */
export async function getDashboard() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const isPaper = sql`${resources.kind} = 'question_paper'`;
  const isNote = sql`${resources.kind} = 'note'`;
  const recent = sql`${resources.publishedAt} > now() - interval '30 days'`;

  const [totals, months, years, places, classes, topViewed, topDownloaded] = await Promise.all([
    db
      .select({
        papers: count(sql`case when ${isPaper} then 1 end`),
        notes: count(sql`case when ${isNote} then 1 end`),
        papersRecent: count(sql`case when ${isPaper} and ${recent} then 1 end`),
        notesRecent: count(sql`case when ${isNote} and ${recent} then 1 end`),
        views: sql<number>`coalesce(sum(${resources.viewCount}), 0)::int`,
        downloads: sql<number>`coalesce(sum(${resources.downloadCount}), 0)::int`,
        subjects: sql<number>`(select count(*)::int from ${subjects})`,
        universities: sql<number>`(select count(*)::int from ${universities})`,
        classes: sql<number>`(select count(*)::int from ${schoolClasses})`,
      })
      .from(resources)
      .where(published),
    // Published per month over the last 12 months; empty months stay as zero.
    db.execute<{ month: string; papers: number; notes: number }>(sql`
      select to_char(m.month, 'YYYY-MM') as month,
        count(r.id) filter (where r.kind = 'question_paper')::int as papers,
        count(r.id) filter (where r.kind = 'note')::int as notes
      from generate_series(
        date_trunc('month', now()) - interval '11 months',
        date_trunc('month', now()),
        interval '1 month'
      ) as m(month)
      left join ${resources} r
        on r.status = 'published' and date_trunc('month', r.published_at) = m.month
      group by m.month
      order by m.month`),
    db
      .select({ year: resources.year, papers: count() })
      .from(resources)
      .where(and(published, isPaper, sql`${resources.year} is not null`))
      .groupBy(resources.year)
      .orderBy(desc(resources.year))
      .limit(10),
    db
      .select({
        slug: universities.slug,
        name: universities.name,
        shortName: universities.shortName,
        papers: count(sql`case when ${isPaper} then 1 end`),
        notes: count(sql`case when ${isNote} then 1 end`),
      })
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .innerJoin(programs, eq(subjects.programId, programs.id))
      .innerJoin(universities, eq(programs.universityId, universities.id))
      .where(published)
      .groupBy(universities.id)
      .orderBy(desc(count()), asc(universities.name)),
    db
      .select({
        slug: schoolClasses.slug,
        name: schoolClasses.name,
        papers: count(sql`case when ${isPaper} then 1 end`),
        notes: count(sql`case when ${isNote} then 1 end`),
      })
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .innerJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(published)
      .groupBy(schoolClasses.id)
      .orderBy(desc(schoolClasses.grade)),
    resourcesWithPlace().where(published).orderBy(desc(resources.viewCount), asc(resources.id)).limit(6),
    resourcesWithPlace().where(published).orderBy(desc(resources.downloadCount), asc(resources.id)).limit(6),
  ]);

  return {
    totals: totals[0] ?? {
      papers: 0,
      notes: 0,
      papersRecent: 0,
      notesRecent: 0,
      views: 0,
      downloads: 0,
      subjects: 0,
      universities: 0,
      classes: 0,
    },
    months: [...months],
    // Oldest first, for the chart.
    years: years.flatMap((row) => (row.year === null ? [] : [{ year: row.year, papers: row.papers }])).reverse(),
    places,
    classes,
    topViewed,
    topDownloaded,
  };
}

/** `%word%` for ILIKE, with the pattern characters in the word escaped. */
export function containsPattern(word: string) {
  return `%${word.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Whether a resource is from that year: a PDF with papers from 2022–2024 is from 2022, 2023 and 2024. */
export function coversYear(year: number) {
  return sql`${year} between coalesce(${resources.yearFrom}, ${resources.year}) and ${resources.year}`;
}

/** Each year a resource is from, one row per year (none without a year). */
export function everyYear() {
  // ::int: there is no generate_series(smallint, smallint).
  return sql<number>`generate_series(coalesce(${resources.yearFrom}, ${resources.year})::int, ${resources.year}::int)`.mapWith(
    Number,
  );
}

/** The explorer's filters as a WHERE clause over the explorer's joins. */
function exploreWhere(filters: Pick<ExploreFilters, "q" | "kind" | "year" | "where">) {
  const conditions: (SQL | undefined)[] = [published];
  if (filters.kind) conditions.push(eq(resources.kind, filters.kind === "paper" ? "question_paper" : filters.kind));
  if (filters.year) conditions.push(coversYear(filters.year));
  const where = filters.where;
  if (where?.kind === "university") conditions.push(eq(universities.slug, where.university));
  if (where?.kind === "program") {
    conditions.push(eq(universities.slug, where.university), eq(programs.slug, where.program));
  }
  if (where?.kind === "class") conditions.push(eq(schoolClasses.slug, where.schoolClass));
  // Every word has to appear in the title, exam label, subject name or code.
  for (const word of searchWords(filters.q)) conditions.push(inArray(resources.id, resourcesMatching(word)));
  return and(...conditions);
}

export function searchWords(q: string) {
  return q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
}

/**
 * Ids of the resources whose title or exam label, or whose subject's name or
 * code, contains `word`. Two lists unioned, not one OR across both tables:
 * Postgres can't use either table's trigram index for an OR that spans a join,
 * so the OR scanned every resource (50 ms at 64k rows against 6 ms).
 */
export function resourcesMatching(word: string) {
  const pattern = containsPattern(word);
  const matched = alias(resources, "matched");
  return union(
    db
      .select({ id: matched.id })
      .from(matched)
      .where(or(ilike(matched.title, pattern), ilike(matched.examLabel, pattern))),
    db
      .select({ id: matched.id })
      .from(matched)
      .innerJoin(subjects, eq(matched.subjectId, subjects.id))
      .where(or(ilike(subjects.name, pattern), ilike(subjects.code, pattern))),
  );
}

/** Sort orders; the id after the key keeps the order stable between pages. */
function exploreOrder(sort: ExploreFilters["sort"]) {
  const keys = {
    added: [desc(resources.publishedAt)],
    year: [sql`${resources.year} desc nulls last`, desc(resources.publishedAt)],
    views: [desc(resources.viewCount), desc(resources.publishedAt)],
    downloads: [desc(resources.downloadCount), desc(resources.publishedAt)],
  }[sort];
  return [...keys, asc(resources.id)];
}

/** One explorer row: the resource with where it sits (for its link and context). */
const exploreRow = {
  id: resources.id,
  slug: resources.slug,
  kind: resources.kind,
  title: resources.title,
  year: resources.year,
  yearFrom: resources.yearFrom,
  publishedAt: resources.publishedAt,
  viewCount: resources.viewCount,
  downloadCount: resources.downloadCount,
  subject: { slug: subjects.slug, name: subjects.name, code: subjects.code, term: subjects.term },
  program: {
    slug: programs.slug,
    shortName: programs.shortName,
    name: programs.name,
    termSystem: programs.termSystem,
  },
  university: { slug: universities.slug, shortName: universities.shortName, name: universities.name },
  schoolClass: { slug: schoolClasses.slug, name: schoolClasses.name },
};

/**
 * One page of the /papers explorer and the total count for its filters.
 * Two queries over the same joins (subject → program → university or class),
 * so rows never multiply.
 */
export async function listResourcePage(filters: ExploreFilters) {
  "use cache: remote";
  // Every distinct search is its own cache entry; they needn't live 30 days.
  if (filters.q) cacheLife("search");
  else cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const matches = exploreWhere(filters);
  const [rows, [total]] = await Promise.all([
    db
      .select(exploreRow)
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(matches)
      .orderBy(...exploreOrder(filters.sort))
      .limit(EXPLORE_PAGE_SIZE)
      .offset((filters.page - 1) * EXPLORE_PAGE_SIZE),
    db
      .select({ count: count() })
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(matches),
  ]);

  // The page's files in one more query, for the peek panel.
  const files = rows.length
    ? await db
        .select({ resourceId: resourceFiles.resourceId, ...fileSelection })
        .from(resourceFiles)
        .where(
          inArray(
            resourceFiles.resourceId,
            rows.map((row) => row.id),
          ),
        )
        .orderBy(asc(resourceFiles.resourceId), asc(resourceFiles.position))
    : [];
  const filesOf = new Map<string, typeof files>();
  for (const file of files) filesOf.set(file.resourceId, [...(filesOf.get(file.resourceId) ?? []), file]);

  return {
    rows: rows.map((row) => ({ ...row, files: filesOf.get(row.id) ?? [] })),
    total: total?.count ?? 0,
  };
}

/**
 * The rail's "Most viewed" or "Recently added" in a place (null: the whole
 * library). A few rows only: no files and no total, unlike an explorer page.
 */
export async function listPlaceActivity(where: ExploreWhere | null, sort: "views" | "added", limit: number) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return db
    .select(exploreRow)
    .from(resources)
    .innerJoin(subjects, eq(resources.subjectId, subjects.id))
    .leftJoin(programs, eq(subjects.programId, programs.id))
    .leftJoin(universities, eq(programs.universityId, universities.id))
    .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
    .where(exploreWhere({ q: "", kind: null, year: null, where }))
    .orderBy(...exploreOrder(sort))
    .limit(limit);
}

/** Years that have published resources, every year of a range included, newest first (the explorer's year filter). */
export async function listResourceYears() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const rows = await db
    .selectDistinct({ year: everyYear() })
    .from(resources)
    .where(and(published, sql`${resources.year} is not null`))
    .orderBy(sql`1 desc`);
  return rows.map((row) => row.year);
}

export async function getCatalogStats() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const [row] = await db
    .select({
      papers: count(sql`case when ${resources.kind} = 'question_paper' then 1 end`),
      notes: count(sql`case when ${resources.kind} = 'note' then 1 end`),
      subjects: sql<number>`(select count(*)::int from ${subjects})`,
      universities: sql<number>`(select count(*)::int from ${universities})`,
    })
    .from(resources)
    .where(published);

  return row ?? { papers: 0, notes: 0, subjects: 0, universities: 0 };
}

/** Every public catalog URL's parts, for the sitemap. Cached; see querySitemapEntries for the live read. */
export async function listSitemapEntries() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return querySitemapEntries();
}

/**
 * The same read without the cache, for IndexNow, which runs right after an
 * admin write and must see it. Five queries, no per-row lookups.
 */
export async function querySitemapEntries() {
  const parents = {
    program: { slug: programs.slug, termSystem: programs.termSystem, termCount: programs.termCount },
    university: { slug: universities.slug },
    schoolClass: { slug: schoolClasses.slug },
  };

  const [universityRows, programRows, classRows, subjectRows, resourceRows] = await Promise.all([
    db.select({ slug: universities.slug, updatedAt: universities.updatedAt }).from(universities),
    db
      .select({ program: parents.program, university: parents.university, updatedAt: programs.updatedAt })
      .from(programs)
      .innerJoin(universities, eq(programs.universityId, universities.id)),
    db.select({ slug: schoolClasses.slug, updatedAt: schoolClasses.updatedAt }).from(schoolClasses),
    db
      .select({
        subject: { slug: subjects.slug, term: subjects.term },
        ...parents,
        updatedAt: subjects.updatedAt,
        // Its questions page is listed when it has repeated questions to show: published, asked in enough exams
        // in papers students can open (as publishedQuestionsOf counts them).
        repeatedQuestions: sql<number>`(
          select count(*) from ${subjectQuestions} q
          where q.subject_id = ${subjects.id} and q.status = 'published' and q.kind = 'repeated'
            and (
              select count(*) from ${subjectQuestionSources} s
              join ${resources} r on r.id = s.resource_id
              where s.question_id = q.id and r.status = 'published'
            ) >= ${REPEATED_MIN_EXAMS}
        )`.mapWith(Number),
        questionsUpdatedAt: sql<Date | null>`(
          select max(q.updated_at) from ${subjectQuestions} q
          where q.subject_id = ${subjects.id} and q.status = 'published'
        )`.mapWith((value: string | Date | null) => (value ? new Date(value) : null)),
      })
      .from(subjects)
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      // An empty subject page is kept out of search (noindex), so out of the sitemap too.
      .where(gt(db.$count(resources, and(eq(resources.subjectId, subjects.id), eq(resources.status, "published"))), 0)),
    db
      .select({
        slug: resources.slug,
        kind: resources.kind,
        subject: { slug: subjects.slug, term: subjects.term },
        ...parents,
        updatedAt: resources.updatedAt,
      })
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(published),
  ]);

  return {
    universities: universityRows,
    programs: programRows,
    classes: classRows,
    subjects: subjectRows,
    resources: resourceRows,
  };
}

// ------------------------------------------------------------------ navigation

export const NAV_UNIVERSITIES = 4;
export const NAV_PROGRAMS = 3;
export const NAV_CLASSES = 4;

/**
 * What the site navigation and footer show: the first few universities
 * (alphabetical) with their first few programs, the first few school
 * classes (highest grade first), published item counts for those, and how
 * many there are in all, for "+2 more" and "All universities (9)". Five
 * small queries, none of which grows with the catalog.
 */
export async function getNavCatalog() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const [universityRows, classRows, [totals]] = await Promise.all([
    db.query.universities.findMany({
      columns: { id: true, slug: true, name: true, shortName: true },
      orderBy: universityOrder,
      limit: NAV_UNIVERSITIES,
      with: {
        programs: {
          columns: { id: true, slug: true, name: true, shortName: true },
          orderBy: asc(programs.name),
          limit: NAV_PROGRAMS,
        },
      },
    }),
    db
      .select({ id: schoolClasses.id, slug: schoolClasses.slug, name: schoolClasses.name })
      .from(schoolClasses)
      .orderBy(...classOrder)
      .limit(NAV_CLASSES),
    db
      .select({
        universities: sql<number>`(select count(*) from ${universities})::int`,
        classes: sql<number>`(select count(*) from ${schoolClasses})::int`,
      })
      .from(sql`(select 1) as one`),
  ]);

  const universityIds = universityRows.map((university) => university.id);
  const classIds = classRows.map((schoolClass) => schoolClass.id);
  const [programRows, classItemRows, streamRows, commonRows] = await Promise.all([
    // Every program of the shown universities: their count, and published items per program.
    universityIds.length
      ? db
          .select({
            id: programs.id,
            universityId: programs.universityId,
            items: count(resources.id),
          })
          .from(programs)
          .leftJoin(subjects, eq(subjects.programId, programs.id))
          .leftJoin(resources, and(eq(resources.subjectId, subjects.id), published))
          .where(inArray(programs.universityId, universityIds))
          .groupBy(programs.id, programs.universityId)
      : Promise.resolve([]),
    classIds.length
      ? db
          .select({ classId: subjects.classId, items: count(resources.id) })
          .from(subjects)
          .leftJoin(resources, and(eq(resources.subjectId, subjects.id), published))
          .where(inArray(subjects.classId, classIds))
          .groupBy(subjects.classId)
      : Promise.resolve([]),
    // The shown classes' streams, with published items of the subjects in each.
    classIds.length
      ? db
          .select({
            classId: classStreams.classId,
            slug: classStreams.slug,
            name: classStreams.name,
            items: count(resources.id),
          })
          .from(classStreams)
          .leftJoin(subjectStreams, eq(subjectStreams.streamId, classStreams.id))
          .leftJoin(resources, and(eq(resources.subjectId, subjectStreams.subjectId), published))
          .where(inArray(classStreams.classId, classIds))
          .groupBy(classStreams.id)
          .orderBy(asc(classStreams.position), asc(classStreams.name))
      : Promise.resolve([]),
    // Published items of the shown classes' subjects in no stream (common to all of them).
    classIds.length
      ? db
          .select({ classId: sql<string>`${subjects.classId}`, items: count(resources.id) })
          .from(subjects)
          .innerJoin(resources, and(eq(resources.subjectId, subjects.id), published))
          .where(and(inArray(subjects.classId, classIds), notExists(subjectsLinkedToStream())))
          .groupBy(subjects.classId)
      : Promise.resolve([]),
  ]);

  const programItems = new Map(programRows.map((row) => [row.id, row.items]));
  return {
    universities: universityRows.map((university) => {
      const all = programRows.filter((row) => row.universityId === university.id);
      return {
        slug: university.slug,
        name: university.name,
        shortName: university.shortName,
        items: all.reduce((sum, row) => sum + row.items, 0),
        programCount: all.length,
        programs: university.programs.map((program) => ({
          slug: program.slug,
          label: program.shortName ?? program.name,
          items: programItems.get(program.id) ?? 0,
        })),
      };
    }),
    classes: classRows.map((schoolClass) => ({
      slug: schoolClass.slug,
      name: schoolClass.name,
      items: classItemRows.find((row) => row.classId === schoolClass.id)?.items ?? 0,
      // A stream's count matches its filtered class page: its own subjects plus the common ones.
      streams: streamRows
        .filter((row) => row.classId === schoolClass.id)
        .map((row) => ({
          slug: row.slug,
          name: row.name,
          items: row.items + (commonRows.find((common) => common.classId === schoolClass.id)?.items ?? 0),
        })),
    })),
    totals: { universities: totals?.universities ?? 0, classes: totals?.classes ?? 0 },
  };
}

export type NavCatalog = Awaited<ReturnType<typeof getNavCatalog>>;

// --------------------------------------------------------------- sidebar tree

/**
 * Every class stream with how many subjects it has, and per class how many
 * subjects are in no stream (common to all), for the sidebar's stream
 * branches. Classes without streams have no rows in `streams`.
 */
export async function listClassStreamCounts() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const [streams, common] = await Promise.all([
    db
      .select({
        id: classStreams.id,
        classId: classStreams.classId,
        slug: classStreams.slug,
        name: classStreams.name,
        subjectCount: db.$count(subjectStreams, eq(subjectStreams.streamId, classStreams.id)),
      })
      .from(classStreams)
      .orderBy(asc(classStreams.position), asc(classStreams.name)),
    db
      .select({ classId: sql<string>`${subjects.classId}`, count: count() })
      .from(subjects)
      .where(and(isNotNull(subjects.classId), notExists(subjectsLinkedToStream())))
      .groupBy(subjects.classId),
  ]);
  return { streams, common };
}

/** A class subject's stream links, for `exists` / `not exists` on `subjects`. */
function subjectsLinkedToStream(streamId?: string) {
  return db
    .select({ one: sql`1` })
    .from(subjectStreams)
    .where(
      and(
        eq(subjectStreams.subjectId, subjects.id),
        streamId === undefined ? undefined : eq(subjectStreams.streamId, streamId),
      ),
    );
}

/** A sidebar branch: one term of a program, a class, or a class's stream (an id, or "common": in no stream). */
export type SubjectPlace = { programId: string; term: number } | { classId: string; stream?: string };

/**
 * The subjects of one semester/year of a program, of one school class, or of
 * one of a class's streams: what a sidebar branch shows when it opens.
 * Loaded on demand (see app/api/catalog/subjects), so the sidebar never
 * ships the whole catalog.
 */
export async function listSubjectsInPlace(place: SubjectPlace) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  return db
    .select({ slug: subjects.slug, name: subjects.name, term: subjects.term })
    .from(subjects)
    .where(
      "classId" in place
        ? and(
            eq(subjects.classId, place.classId),
            place.stream === undefined
              ? undefined
              : place.stream === "common"
                ? notExists(subjectsLinkedToStream())
                : exists(subjectsLinkedToStream(place.stream)),
          )
        : and(eq(subjects.programId, place.programId), eq(subjects.term, place.term)),
    )
    .orderBy(asc(subjects.name))
    .limit(200);
}

// ---------------------------------------------------------------- public lists

/**
 * One page of the /universities table: universities whose name, short name
 * or programs match every word, optionally only those offering a program
 * (by its short name, e.g. "BCA"), with their programs and totals.
 */
export async function listUniversityPage({ q, program, page }: { q: string; program: string; page: number }) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const programVectors = sql`coalesce((select string_agg(${programs.search}::text, ' ') from ${programs} where ${programs.universityId} = ${universities.id}), '')::tsvector`;
  const where = and(
    matchesSearch(sql`${universities.search} || ${programVectors}`, q),
    program
      ? sql`exists (select 1 from ${programs} where ${programs.universityId} = ${universities.id} and coalesce(${programs.shortName}, ${programs.name}) = ${program})`
      : undefined,
  );
  const [ids, [total]] = await Promise.all([
    db
      .select({ id: universities.id })
      .from(universities)
      .where(where)
      .orderBy(...universityOrder, asc(universities.id))
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db.select({ count: count() }).from(universities).where(where),
  ]);
  const rows = ids.length
    ? await db.query.universities.findMany({
        columns: { id: true, slug: true, name: true, shortName: true, location: true },
        extras: { items: universityItems.as("items") },
        where: inArray(
          universities.id,
          ids.map((row) => row.id),
        ),
        orderBy: universityOrder,
        with: {
          programs: { columns: { id: true, slug: true, name: true, shortName: true }, orderBy: asc(programs.name) },
        },
      })
    : [];
  return { rows, total: total?.count ?? 0 };
}

/** Program short names offered anywhere ("BCA", "BBA"), for the /universities filter. */
export async function listProgramLabels() {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const label = sql<string>`coalesce(${programs.shortName}, ${programs.name})`;
  const rows = await db.selectDistinct({ label }).from(programs).orderBy(label);
  return rows.map((row) => row.label);
}

/** One page of the /classes table. */
export async function listClassPage({ q, page }: { q: string; page: number }) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const where = matchesSearch(schoolClasses.search, q);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: schoolClasses.id,
        slug: schoolClasses.slug,
        name: schoolClasses.name,
        grade: schoolClasses.grade,
        items: classItems,
      })
      .from(schoolClasses)
      .where(where)
      .orderBy(...classOrder)
      .limit(PAGE_SIZE)
      .offset(pageOffset(page)),
    db.select({ count: count() }).from(schoolClasses).where(where),
  ]);
  return { rows, total: total?.count ?? 0 };
}

// ---------------------------------------------------------------- /papers places

/**
 * One page of the /papers "Where" filter, searched on the server: each
 * university ("u/<slug>"), then its programs ("u/<slug>/<program>"), then
 * the school classes ("class/<slug>"), highest grade first. A program matches
 * on its own words or its university's, so "PU" finds PU and its programs.
 * Asks for one extra row to tell whether another page follows.
 */
export async function findPlaceOptions({
  q = "",
  page = 1,
}: {
  q?: string;
  page?: number;
}): Promise<FilterOptionsPage> {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  const always = sql`true`;
  const universityMatch = matchesSearch(universities.search, q) ?? always;
  const programMatch = matchesSearch(sql`${programs.search} || ${universities.search}`, q) ?? always;
  const classMatch = matchesSearch(schoolClasses.search, q) ?? always;

  const rows = await db.execute<{ value: string; label: string; detail: string | null }>(sql`
    select value, label, detail from (
      select 0 as grp, ${universities.name} as k1, '' as k2, 0 as k3,
        'u/' || ${universities.slug} as value, ${universities.name} as label, 'All programs' as detail
      from ${universities}
      where ${universityMatch}
      union all
      select 0, ${universities.name}, coalesce(${programs.shortName}, ${programs.name}), 0,
        'u/' || ${universities.slug} || '/' || ${programs.slug},
        coalesce(${programs.shortName}, ${programs.name}),
        coalesce(${universities.shortName}, ${universities.name})
      from ${programs}
      inner join ${universities} on ${universities.id} = ${programs.universityId}
      where ${programMatch}
      union all
      select 1, '', '', -${schoolClasses.grade},
        'class/' || ${schoolClasses.slug}, ${schoolClasses.name}, 'School'
      from ${schoolClasses}
      where ${classMatch}
    ) as places
    order by grp, k1, k2, k3, value
    limit ${FILTER_PAGE_SIZE + 1} offset ${(page - 1) * FILTER_PAGE_SIZE}`);

  const options = [...rows].map(({ value, label, detail }) => ({ value, label, detail }));
  return {
    options: options.slice(0, FILTER_PAGE_SIZE),
    nextPage: options.length > FILTER_PAGE_SIZE ? page + 1 : null,
  };
}

/** The label of the place a /papers link filters by ("PU · BCA"), or null when it doesn't exist. */
export async function getPlaceLabel(where: ExploreWhere | null): Promise<string | null> {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);

  if (!where) return null;
  if (where.kind === "class") {
    const [row] = await db
      .select({ label: schoolClasses.name })
      .from(schoolClasses)
      .where(eq(schoolClasses.slug, where.schoolClass));
    return row?.label ?? null;
  }
  if (where.kind === "university") {
    const [row] = await db
      .select({ label: universities.name })
      .from(universities)
      .where(eq(universities.slug, where.university));
    return row?.label ?? null;
  }
  const [row] = await db
    .select({
      label: sql<string>`coalesce(${universities.shortName}, ${universities.name}) || ' · ' || coalesce(${programs.shortName}, ${programs.name})`,
    })
    .from(programs)
    .innerJoin(universities, eq(universities.id, programs.universityId))
    .where(and(eq(universities.slug, where.university), eq(programs.slug, where.program)));
  return row?.label ?? null;
}
