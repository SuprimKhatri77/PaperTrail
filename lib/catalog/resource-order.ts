import "server-only";

import { and, asc, eq, type SQL, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { type ResourceKind, resources } from "@/lib/db/schema";

/*
 * A subject's papers, notes and syllabi each have their own order, set by
 * dragging in the admin (resources.position, lowest first). These helpers
 * keep the rules in one place.
 */

/**
 * The default order, also the tie-break after position: notes for the whole
 * subject first then by unit, papers and syllabi newest year first. The
 * migration that added position filled it in this order.
 */
export const defaultResourceOrder = [
  sql`${resources.unitNumber} asc nulls first`,
  sql`${resources.year} desc nulls last`,
  asc(resources.title),
  asc(resources.id),
];

/** The order a subject's lists show in: the admin's order, then the default. */
export const resourceOrder = [asc(resources.position), ...defaultResourceOrder];

/**
 * Position for a resource joining a subject's list of this kind (a new
 * upload, or one moved there): question papers and syllabi go first (usually
 * the latest year), notes last (usually the next unit).
 */
export function joiningPosition(subjectId: string, kind: ResourceKind): SQL {
  const list = sql`from ${resources} where ${resources.subjectId} = ${subjectId} and ${resources.kind} = ${kind}`;
  return kind === "note"
    ? sql`(select coalesce(max(${resources.position}) + 1, 0) ${list})`
    : sql`(select coalesce(min(${resources.position}) - 1, 0) ${list})`;
}

type Executor = Pick<typeof db, "execute">;

/**
 * Saves a list's order: the ids in their new order get positions 0, 1, 2…
 * Raw SQL so updated_at stays: a new order isn't a change to the resource.
 */
export async function writeResourceOrder(tx: Executor, ids: string[]) {
  if (ids.length === 0) return;
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  await tx.execute(sql`
    update ${resources} set position = (o.ord - 1)::integer
    from unnest(array[${list}]::uuid[]) with ordinality as o(id, ord)
    where ${resources.id} = o.id`);
}

/** The ids of a subject's list of this kind in the default order (for "Reset"). */
export async function defaultOrderIds(tx: Pick<typeof db, "select">, subjectId: string, kind: ResourceKind) {
  const rows = await tx
    .select({ id: resources.id })
    .from(resources)
    .where(and(eq(resources.subjectId, subjectId), eq(resources.kind, kind)))
    .orderBy(...defaultResourceOrder);
  return rows.map((row) => row.id);
}
