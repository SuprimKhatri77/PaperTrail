import "server-only";

import { and, count, desc, eq, sql } from "drizzle-orm";
import { alias, type PgSelect } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { catalogEdits, resources, subjects } from "@/lib/db/schema";
import { matchesSearch } from "@/lib/db/text-search";
import { PAGE_SIZE, pageOffset } from "@/lib/list-params";

/*
 * Admin read for the log of live edits the admin's agent made through the MCP
 * server. The log has no foreign key (it outlives a deleted paper or subject),
 * so the target is left-joined and its title is null once it is gone.
 */

const resourceSubjects = alias(subjects, "resource_subjects");

const targetTitle = sql<string | null>`coalesce(${resources.title}, ${subjects.name})`;
const vector = sql`to_tsvector('simple', ${catalogEdits.reason} || ' ' || coalesce(${resources.title}, '') || ' ' || coalesce(${subjects.name}, '') || ' ' || coalesce(${resourceSubjects.name}, ''))`;

/** One page of agent edits, newest first, with the total for the search. */
export async function listCatalogEditsForAdmin({
  q = "",
  page = 1,
  limit = PAGE_SIZE,
}: { q?: string; page?: number; limit?: number } = {}) {
  const where = matchesSearch(vector, q);
  const [rows, [total]] = await Promise.all([
    base(
      db
        .select({
          id: catalogEdits.id,
          target: catalogEdits.target,
          targetId: catalogEdits.targetId,
          changes: catalogEdits.changes,
          reason: catalogEdits.reason,
          madeBy: catalogEdits.madeBy,
          createdAt: catalogEdits.createdAt,
          targetTitle,
          subjectName: sql<string | null>`${resourceSubjects.name}`,
        })
        .from(catalogEdits)
        .$dynamic(),
    )
      .where(where)
      .orderBy(desc(catalogEdits.createdAt), desc(catalogEdits.id))
      .limit(limit)
      .offset(pageOffset(page, limit)),
    base(db.select({ count: count() }).from(catalogEdits).$dynamic()).where(where),
  ]);
  return { rows, total: total?.count ?? 0 };
}

export type AdminCatalogEditRow = Awaited<ReturnType<typeof listCatalogEditsForAdmin>>["rows"][number];

function base<T extends PgSelect>(query: T) {
  return query
    .leftJoin(resources, and(eq(catalogEdits.target, "resource"), eq(resources.id, catalogEdits.targetId)))
    .leftJoin(subjects, and(eq(catalogEdits.target, "subject"), eq(subjects.id, catalogEdits.targetId)))
    .leftJoin(resourceSubjects, eq(resourceSubjects.id, resources.subjectId));
}
