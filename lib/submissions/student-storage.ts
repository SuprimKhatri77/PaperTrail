import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { redis, redisKey } from "@/lib/redis";

/*
 * A budget for students' files, apart from the 9 GB storage cap
 * (lib/storage/quota.ts). Anyone can send a paper without an account, so a
 * script could otherwise fill storage with files nobody reviewed and block
 * the admin's own uploads until the daily cleanup. Students' files waiting
 * for review stay under 500 MB in all; past that, students are asked to try
 * later while admins upload as usual. The budget frees up as submissions are
 * approved or rejected, and as abandoned uploads are cleaned up.
 *
 * Waiting files are counted from the database (submission_uploads and
 * submission_files on this bucket: approving or rejecting deletes the
 * submission), plus uploads signed but not completed yet. Those sit in
 * uploads/ (the bucket empties it after a day) with no row, so a script that
 * never completes would slip past a database count; they're counted in Redis
 * by the hour for a day, and taken off when completed.
 */

export const studentCapBytes = 500 * 1000 ** 2;

export const studentStorageBusyMessage = "Uploads are busy right now. Try again in a few hours.";

/** Students' files on this bucket with a row: uploaded but not sent, and sent but not reviewed. */
export async function studentStoredBytes(): Promise<number> {
  if (!env.FILES_URL) return 0;
  // A safe like pattern: the env schema keeps % and _ out of FILES_URL.
  const onBucket = `${env.FILES_URL}/%`;
  const [row] = await db.execute<{ bytes: string }>(sql`
    select (
      coalesce((select sum(size_bytes) from submission_files where url like ${onBucket}), 0)
      + coalesce((select sum(size_bytes) from submission_uploads where url like ${onBucket}), 0)
    )::text as bytes
  `);
  return Number(row?.bytes ?? 0);
}

const hour = 60 * 60;
const window = 24;

function hourKey(hoursAgo = 0) {
  return redisKey(`pt:student-upload-bytes:${Math.floor(Date.now() / 1000 / hour) - hoursAgo}`);
}

/** Bytes of students' uploads signed in the last day and not completed. 0 if Redis is down. */
export async function unfinishedStudentBytes(): Promise<number> {
  try {
    const counts = await redis.mget<(number | null)[]>(...Array.from({ length: window }, (_, n) => hourKey(n)));
    return Math.max(
      0,
      counts.reduce<number>((sum, count) => sum + Number(count ?? 0), 0),
    );
  } catch (error) {
    console.error("[student-storage] Redis unavailable, not counting unfinished uploads", error);
    return 0;
  }
}

/** Notes bytes just signed for a student (positive) or completed or deleted (negative). */
export async function noteUnfinishedStudentBytes(bytes: number) {
  if (!bytes) return;
  try {
    const key = hourKey();
    await redis.incrby(key, bytes);
    await redis.expire(key, (window + 1) * hour);
  } catch (error) {
    console.error("[student-storage] Redis unavailable, unfinished upload not counted", error);
  }
}

/** Whether students' new files of `incomingBytes` still fit in their budget. */
export async function studentHasRoomFor(incomingBytes: number, cap = studentCapBytes) {
  const [stored, unfinished] = await Promise.all([studentStoredBytes(), unfinishedStudentBytes()]);
  return stored + unfinished + incomingBytes <= cap;
}
