import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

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

type Executor = Pick<typeof db, "execute">;

/**
 * Saves a list's order: the ids in their new order get positions 0, 1, 2…
 * (or start, start + 1…). Raw SQL so updated_at stays: a new order isn't a
 * change to the resource.
 */
export async function writeResourceOrder(tx: Executor, ids: string[], start = 0) {
  if (ids.length === 0) return;
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  await tx.execute(sql`
    update ${resources} set position = (${start} + o.ord - 1)::integer
    from unnest(array[${list}]::uuid[]) with ordinality as o(id, ord)
    where ${resources.id} = o.id`);
}

/**
 * Holds one subject's list of a kind until the transaction ends, so saves,
 * reorders and new uploads to it take turns (rows inserted meanwhile would
 * otherwise slip past a row lock).
 */
export async function lockResourceList(tx: Executor, subjectId: string, kind: ResourceKind) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`resource-order:${subjectId}:${kind}`}))`);
}

type Placed = { unitNumber: number | null; year: number | null; title: string };

/** The default order as a comparison (see defaultResourceOrder): below 0 when a comes first. */
function compareDefault(a: Placed, b: Placed) {
  if (a.unitNumber !== b.unitNumber) {
    if (a.unitNumber === null) return -1;
    if (b.unitNumber === null) return 1;
    return a.unitNumber - b.unitNumber;
  }
  if (a.year !== b.year) {
    if (a.year === null) return 1;
    if (b.year === null) return -1;
    return b.year - a.year;
  }
  return a.title.localeCompare(b.title);
}

/**
 * Makes room in a subject's list of this kind for a resource joining it (a
 * new upload, or one moved there) and returns the position to give it. It
 * goes where the default order puts it among what's there (a 2016 paper
 * below 2018, a unit 3 note after unit 2), and before the first item that
 * would come after it when the list has been reordered by hand. The rest of
 * the list keeps its order. Call it in the transaction that saves the
 * resource.
 */
export async function joiningPosition(
  tx: Executor & Pick<typeof db, "select">,
  subjectId: string,
  kind: ResourceKind,
  joining: Placed,
) {
  await lockResourceList(tx, subjectId, kind);
  const rows = await tx
    .select({ id: resources.id, unitNumber: resources.unitNumber, year: resources.year, title: resources.title })
    .from(resources)
    .where(and(eq(resources.subjectId, subjectId), eq(resources.kind, kind)))
    .orderBy(...resourceOrder);
  const found = rows.findIndex((row) => compareDefault(row, joining) > 0);
  const slot = found === -1 ? rows.length : found;
  const ids = rows.map((row) => row.id);
  await writeResourceOrder(tx, ids.slice(0, slot));
  await writeResourceOrder(tx, ids.slice(slot), slot + 1);
  return slot;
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
