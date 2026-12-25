import "server-only";

import { inArray, lt } from "drizzle-orm";

import { db } from "@/lib/db";
import { pendingUploads, submissionUploads } from "@/lib/db/schema";
import { deleteStoredFiles } from "./server";

/** Uploads not saved into a paper or note within a day are abandoned. */
export const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;
const MAX_BATCHES = 10;

type StoredFile = { key: string; url: string };

class StorageDeleteFailed extends Error {}

/**
 * Deletes abandoned uploads: files an admin uploaded but never saved into a
 * paper or note (pending_uploads), and files a student uploaded but never
 * sent (submission_uploads). Their files in storage go first, then their
 * rows. Each batch is one transaction, so if storage doesn't confirm the
 * delete the rows come back and the next run tries again. A resource or
 * submission saved at the same moment can't end up with deleted files: rows
 * taken here are locked, and saving fails when it can't claim every upload
 * it names.
 */
export async function cleanUpAbandonedUploads({
  now = new Date(),
  deleteFiles = deleteStoredFiles,
}: { now?: Date; deleteFiles?: (files: StoredFile[]) => Promise<boolean> } = {}) {
  const cutoff = new Date(now.getTime() - ABANDONED_AFTER_MS);
  let deleted = 0;
  for (const table of [pendingUploads, submissionUploads]) {
    const result = await cleanUpTable(table, cutoff, deleteFiles);
    deleted += result.deleted;
    if (result.failed) return { deleted, failed: true };
  }
  return { deleted, failed: false };
}

async function cleanUpTable(
  table: typeof pendingUploads | typeof submissionUploads,
  cutoff: Date,
  deleteFiles: (files: StoredFile[]) => Promise<boolean>,
) {
  let deleted = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    let taken: number;
    try {
      taken = await db.transaction(async (tx) => {
        const stale = tx
          .select({ key: table.storageKey })
          .from(table)
          .where(lt(table.createdAt, cutoff))
          .orderBy(table.createdAt)
          .limit(BATCH)
          .for("update", { skipLocked: true });
        const rows = await tx
          .delete(table)
          .where(inArray(table.storageKey, stale))
          .returning({ key: table.storageKey, url: table.url });
        if (rows.length && !(await deleteFiles(rows))) throw new StorageDeleteFailed();
        return rows.length;
      });
    } catch (error) {
      if (error instanceof StorageDeleteFailed) return { deleted, failed: true };
      throw error;
    }
    deleted += taken;
    if (taken < BATCH) break;
  }
  return { deleted, failed: false };
}
