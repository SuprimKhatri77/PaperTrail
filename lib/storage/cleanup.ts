import "server-only";

import { inArray, lt } from "drizzle-orm";

import { db } from "@/lib/db";
import { pendingUploads } from "@/lib/db/schema";
import { deleteStoredFiles } from "./server";

/** Uploads not saved into a paper or note within a day are abandoned. */
export const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;
const MAX_BATCHES = 10;

class StorageDeleteFailed extends Error {}

/**
 * Deletes abandoned uploads: their files in storage, then their rows. Each
 * batch is one transaction, so if storage doesn't confirm the delete the rows
 * come back and the next run tries again. A resource saved at the same moment
 * can't end up with deleted files: rows taken here are locked, and the create
 * action fails when it can't claim every upload it names.
 */
export async function cleanUpAbandonedUploads({
  now = new Date(),
  deleteFiles = deleteStoredFiles,
}: { now?: Date; deleteFiles?: (keys: string[]) => Promise<boolean> } = {}) {
  const cutoff = new Date(now.getTime() - ABANDONED_AFTER_MS);
  let deleted = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    let taken: number;
    try {
      taken = await db.transaction(async (tx) => {
        const stale = tx
          .select({ key: pendingUploads.storageKey })
          .from(pendingUploads)
          .where(lt(pendingUploads.createdAt, cutoff))
          .orderBy(pendingUploads.createdAt)
          .limit(BATCH)
          .for("update", { skipLocked: true });
        const rows = await tx
          .delete(pendingUploads)
          .where(inArray(pendingUploads.storageKey, stale))
          .returning({ key: pendingUploads.storageKey });
        if (rows.length && !(await deleteFiles(rows.map((row) => row.key)))) throw new StorageDeleteFailed();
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
