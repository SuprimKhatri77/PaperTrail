import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/lib/db";
import { programs, resources, schoolClasses, subjects, universities } from "@/lib/db/schema";
import { CATALOG_TAG } from "./cache";
import { subjectPathOf } from "./paths";
import { subjectStreamsVector } from "./stream-search";
import { normalizeSearch, toPrefixQuery } from "./search-query";

/*
 * Full-text search over subjects and published papers/notes.
 *
 * Every catalog table has a generated `search` tsvector. A query matches when
 * all its words (as prefixes) appear somewhere along the row's chain, e.g.
 * "bca sem 1 micro" matches the program (bca, semester), the subject term
 * (1) and the subject name (micro…). The vectors are concatenated at query
 * time, so this scans subjects/resources rather than using a GIN index: fine
 * for tens of thousands of rows, and results are cached per query. Past that,
 * move to a denormalised search table with one indexed vector per row.
 */

const SUBJECT_LIMIT = 8;
const RESOURCE_LIMIT = 20;

const empty = sql`''::tsvector`;
const parentVectors = sql`${subjects.search}
  || coalesce(${programs.search}, ${empty})
  || coalesce(${universities.search}, ${empty})
  || coalesce(${schoolClasses.search}, ${empty})
  || ${subjectStreamsVector}`;

const parentColumns = {
  subject: { slug: subjects.slug, name: subjects.name, code: subjects.code, term: subjects.term },
  program: {
    slug: programs.slug,
    name: programs.name,
    shortName: programs.shortName,
    termSystem: programs.termSystem,
  },
  university: { slug: universities.slug, name: universities.name, shortName: universities.shortName },
  schoolClass: { slug: schoolClasses.slug, name: schoolClasses.name },
};

export type SearchResults = Awaited<ReturnType<typeof runSearch>>;

/** Searches the catalog. Input is normalised first so equivalent queries share a cache entry. */
export async function searchCatalog(input: string) {
  const normalized = normalizeSearch(input);
  if (!normalized) return { query: "", subjects: [], resources: [] };
  return runSearch(normalized);
}

async function runSearch(normalized: string) {
  "use cache: remote";
  // Each typed query is its own Redis entry: the search profile drops unpopular ones after a day, not 30.
  cacheLife("search");
  cacheTag(CATALOG_TAG);

  const query = sql`to_tsquery('simple', ${toPrefixQuery(normalized)})`;
  const subjectVector = parentVectors;
  const resourceVector = sql`${resources.search} || ${parentVectors}`;

  const [subjectRows, resourceRows] = await Promise.all([
    db
      .select({
        id: subjects.id,
        ...parentColumns,
        paperCount: db.$count(
          resources,
          and(
            eq(resources.subjectId, subjects.id),
            eq(resources.kind, "question_paper"),
            eq(resources.status, "published"),
          ),
        ),
        noteCount: db.$count(
          resources,
          and(eq(resources.subjectId, subjects.id), eq(resources.kind, "note"), eq(resources.status, "published")),
        ),
      })
      .from(subjects)
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(sql`(${subjectVector}) @@ ${query}`)
      .orderBy(desc(sql`ts_rank(${subjects.search}, ${query})`), subjects.name)
      .limit(SUBJECT_LIMIT),
    db
      .select({
        id: resources.id,
        slug: resources.slug,
        kind: resources.kind,
        title: resources.title,
        year: resources.year,
        ...parentColumns,
      })
      .from(resources)
      .innerJoin(subjects, eq(resources.subjectId, subjects.id))
      .leftJoin(programs, eq(subjects.programId, programs.id))
      .leftJoin(universities, eq(programs.universityId, universities.id))
      .leftJoin(schoolClasses, eq(subjects.classId, schoolClasses.id))
      .where(and(eq(resources.status, "published"), sql`(${resourceVector}) @@ ${query}`))
      .orderBy(
        desc(sql`ts_rank(${resources.search} || ${subjects.search}, ${query})`),
        sql`${resources.year} desc nulls last`,
        resources.title,
      )
      .limit(RESOURCE_LIMIT),
  ]);

  // Rows whose parents did not join (should not happen) have no URL; drop them.
  return {
    query: normalized,
    subjects: subjectRows.flatMap((row) => {
      const path = subjectPathOf(row);
      return path ? [{ ...row, path }] : [];
    }),
    resources: resourceRows.flatMap((row) => {
      const path = subjectPathOf(row);
      return path ? [{ ...row, path }] : [];
    }),
  };
}
