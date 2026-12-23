"use server";

import { and, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";

import type { ActionResult } from "@/lib/admin/action";
import { missingPaperYears } from "@/lib/catalog/missing-years";
import { db } from "@/lib/db";
import { paperRequests, resources, subjects } from "@/lib/db/schema";
import { tooManyMessage } from "@/lib/submissions/rate-limit";
import { consumePaperRequest, firstTimeAsking, forgetAsking, visitorOf } from "./limits";

const input = z.object({ subjectId: z.uuid(), year: z.number().int().min(1950).max(2200) });

/**
 * "Request this paper": one click, no account, nothing personal kept. Counts
 * once per visitor for a subject's year that no published paper covers.
 * Nothing public changes (the counts show only in the admin), so the cached
 * subject page stays as it is.
 */
export async function requestPaper(raw: z.input<typeof input>): Promise<ActionResult<null>> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That year can't be requested." };
  const { subjectId, year } = parsed.data;

  const visitor = visitorOf(await headers());
  const limit = await consumePaperRequest(visitor);
  if (!limit.allowed) return { ok: false, error: tooManyMessage(limit.retryAfter) };

  // Only a year the subject page offers: one its published papers miss.
  const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
  if (!subject) return { ok: false, error: "This subject isn't on the site anymore." };
  const papers = await db
    .select({ year: resources.year, yearFrom: resources.yearFrom })
    .from(resources)
    .where(
      and(eq(resources.subjectId, subjectId), eq(resources.kind, "question_paper"), eq(resources.status, "published")),
    );
  if (!missingPaperYears(papers, new Date().getFullYear()).includes(year)) {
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
    await db
      .insert(paperRequests)
      .values({ subjectId, year })
      .onConflictDoUpdate({
        target: [paperRequests.subjectId, paperRequests.year],
        set: { count: sql`${paperRequests.count} + 1`, lastRequestedAt: sql`now()` },
      });
  } catch (error) {
    await forgetAsking(visitor, subjectId, year);
    throw error;
  }
  return { ok: true, data: null };
}
