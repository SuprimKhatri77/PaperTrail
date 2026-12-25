import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { subjects, subjectSlugRedirects } from "@/lib/db/schema";

/*
 * A subject's old addresses, for the admin's subject actions and the MCP
 * catalog tools (the paper equivalents are in resource-columns.ts). An old
 * slug redirects within the subject's program, whatever the term, or within
 * its class: see subjectSlugRedirects.
 */

type Tx = Pick<typeof db, "select" | "insert" | "delete">;
/** Where a subject sits: a program or a class, never both. */
type Parent = { programId: string | null; classId: string | null };
type Address = { slug: string; term: number | null };

/** A subject now lives at this slug: an old address of another subject with the same slug there stops redirecting. */
export async function claimSubjectAddress(tx: Tx, parent: Parent, slug: string) {
  const sameParent = parent.programId
    ? eq(subjects.programId, parent.programId)
    : parent.classId
      ? eq(subjects.classId, parent.classId)
      : undefined;
  if (!sameParent) throw new Error("A subject sits in a program or a class.");
  await tx
    .delete(subjectSlugRedirects)
    .where(
      and(
        eq(subjectSlugRedirects.slug, slug),
        inArray(subjectSlugRedirects.subjectId, tx.select({ id: subjects.id }).from(subjects).where(sameParent)),
      ),
    );
}

/**
 * A subject's address changed (a new slug, or another term): its old one redirects to it from now on, and its new
 * one is its own. Nothing happens when the address is the same.
 */
export async function recordSubjectAddressChange(
  tx: Tx,
  subjectId: string,
  parent: Parent,
  from: Address,
  to: Address,
) {
  if (from.slug === to.slug && from.term === to.term) return;
  await claimSubjectAddress(tx, parent, to.slug);
  await tx
    .insert(subjectSlugRedirects)
    .values({ subjectId, slug: from.slug })
    .onConflictDoUpdate({
      target: [subjectSlugRedirects.subjectId, subjectSlugRedirects.slug],
      set: { createdAt: new Date() },
    });
}
