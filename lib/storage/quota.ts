import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { screenshotBudgetBytes } from "@/lib/seo/og-screenshots";
import { unfinishedStudentBytes } from "@/lib/submissions/student-storage";

/**
 * R2's free tier stores 10 GB. New files are refused once what's stored would
 * pass 9 GB, so the bucket never reaches the paid tier.
 *
 * What's stored is added up from the database, not listed from the bucket
 * (listing every object costs requests): every R2 file has a row with its
 * size (resource_files, pending_uploads, submission_files,
 * submission_uploads) and its link on FILES_URL, so each environment counts
 * its own bucket. (Not by the key: seeded files on UploadThing have keys with
 * a "/" too.)
 * Students' uploads signed but not completed have no row yet, and are added
 * from their own count (lib/submissions/student-storage.ts). The pages' share
 * screenshots (og/, lib/seo/og-screenshots.ts) have no rows either: they count
 * as the space set aside for them, screenshotBudgetBytes, which the job that
 * takes them never goes past. The 1 GB left over covers what none of these
 * sees: an admin's uploads signed but not completed (R2 deletes uploads/ after
 * a day), a file briefly in two places while it's filed, and uploads signed at
 * the same moment.
 */
export const storageCapBytes = 9 * 1000 ** 3;

export async function storedBytes(): Promise<number> {
  if (!env.FILES_URL) return 0;
  // A safe like pattern: the env schema keeps % and _ out of FILES_URL.
  const onBucket = `${env.FILES_URL}/%`;
  const [row] = await db.execute<{ bytes: string }>(sql`
    select (
      coalesce((select sum(size_bytes) from resource_files where url like ${onBucket}), 0)
      + coalesce((select sum(size_bytes) from pending_uploads where url like ${onBucket}), 0)
      + coalesce((select sum(size_bytes) from submission_files where url like ${onBucket}), 0)
      + coalesce((select sum(size_bytes) from submission_uploads where url like ${onBucket}), 0)
    )::text as bytes
  `);
  return Number(row?.bytes ?? 0);
}

export const storageFullMessage = "Uploads are paused: file storage is nearly full. Try again later.";

/** Whether new files of `incomingBytes` in all still fit under the cap, beside the screenshots' share. */
export async function hasRoomFor(incomingBytes: number, cap = storageCapBytes) {
  const [stored, unfinished] = await Promise.all([storedBytes(), unfinishedStudentBytes()]);
  return stored + unfinished + screenshotBudgetBytes + incomingBytes <= cap;
}
