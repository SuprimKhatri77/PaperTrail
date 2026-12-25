"use server";

import { and, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";

import type { ActionResult } from "@/lib/admin/action";
import { missingPaperYears } from "@/lib/catalog/missing-years";
import { db } from "@/lib/db";
import { paperRequests, resources, subjectPaperRequests, subjects } from "@/lib/db/schema";
import { tooManyMessage } from "@/lib/submissions/rate-limit";
import { consumePaperRequest, firstTimeAsking, forgetAsking, visitorOf } from "./limits";

// A year, or null for "any paper" of a subject that has none yet.
const input = z.object({ subjectId: z.uuid(), year: z.number().int().min(1950).max(2200).nullable() });

/**
 * "Request this paper": one click, no account, nothing personal kept. Counts
 * once per visitor for a subject's year that no published paper covers, or
 * (year null, "Request papers") for a subject with no published papers at
 * all. Nothing public changes (the counts show only in the admin), so the
 * cached subject page stays as it is.
 */
export async function requestPaper(raw: z.input<typeof input>): Promise<ActionResult<null>> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That year can't be requested." };
  const { subjectId, year } = parsed.data;

  const visitor = visitorOf(await headers());
  const limit = await consumePaperRequest(visitor);
  if (!limit.allowed) return { ok: false, error: tooManyMessage(limit.retryAfter) };

  // Only what the subject page offers: a year its published papers miss, or
  // any year while it has none.
  const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
  if (!subject) return { ok: false, error: "This subject isn't on the site anymore." };
  const papers = await db
    .select({ year: resources.year, yearFrom: resources.yearFrom })
    .from(resources)
    .where(
      and(eq(resources.subjectId, subjectId), eq(resources.kind, "question_paper"), eq(resources.status, "published")),
    );
  if (year === null) {
    if (papers.length > 0) return { ok: false, error: "Papers are here now. Refresh the page to see them." };
  } else if (!missingPaperYears(papers, new Date().getFullYear()).includes(year)) {
    return { ok: false, error: `The ${year} paper is already here. Refresh the page to see it.` };
  }

  let first: boolean;
  try {
    first = await firstTimeAsking(visitor, subjectId, year);
  } catch (error) {
    console.error("[requests] Redis unavailable, request not counted", error);
    return { ok: false, error: "Couldn't save that just now. Try again in a moment." };
  }
  // Asked before: already counted, and the same thanks.
  if (!first) return { ok: true, data: null };

  try {
    if (year === null) {
      await db
        .insert(subjectPaperRequests)
        .values({ subjectId })
        .onConflictDoUpdate({
          target: subjectPaperRequests.subjectId,
          set: { count: sql`${subjectPaperRequests.count} + 1`, lastRequestedAt: sql`now()` },
        });
    } else {
      await db
        .insert(paperRequests)
        .values({ subjectId, year })
        .onConflictDoUpdate({
          target: [paperRequests.subjectId, paperRequests.year],
          set: { count: sql`${paperRequests.count} + 1`, lastRequestedAt: sql`now()` },
        });
    }
  } catch (error) {
    await forgetAsking(visitor, subjectId, year);
    throw error;
  }
  return { ok: true, data: null };
}
