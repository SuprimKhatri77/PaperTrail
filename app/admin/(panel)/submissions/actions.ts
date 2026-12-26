"use server";

import { asc, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { assertSubjectExists, claimAddress, resourceColumns } from "@/lib/admin/resource-columns";
import { checkFileSet } from "@/lib/catalog/files";
import { joiningPosition } from "@/lib/catalog/resource-order";
import { resourceInput } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { resourceFiles, resources, submissionFiles, submissions } from "@/lib/db/schema";
import { fileLater } from "@/lib/storage/file-later";
import { fileResource } from "@/lib/storage/filing";
import { storageReady } from "@/lib/storage/r2";
import { deleteStoredFiles } from "@/lib/storage/server";

const gone = "This was already approved or rejected. The queue now shows what's left.";

/**
 * Publishes a student's submission as a normal paper or note, with the
 * details as the admin fixed them, and takes it off the queue. Its files
 * move over, then are filed under the paper's readable keys. adminAction checks the admin
 * session and expires the catalog cache, like an admin upload.
 */
export const approveSubmission = adminAction(
  z.intersection(resourceInput, z.object({ id: z.uuid() })),
  async ({ id, ...input }) => {
    await assertSubjectExists(input.subjectId);
    const columns = await resourceColumns(input);

    const resourceId = await db.transaction(async (tx) => {
      // Locked, so two admins approving at once can't publish it twice.
      const [submission] = await tx
        .select({ id: submissions.id })
        .from(submissions)
        .where(eq(submissions.id, id))
        .for("update");
      if (!submission) throw new ActionError(gone);

      const files = await tx
        .select()
        .from(submissionFiles)
        .where(eq(submissionFiles.submissionId, id))
        .orderBy(asc(submissionFiles.position));
      const fileCheck = checkFileSet(files);
      if (!fileCheck.ok) throw new ActionError(fileCheck.error);

      const [row] = await tx
        .insert(resources)
        .values({
          ...columns,
          subjectId: input.subjectId,
          position: await joiningPosition(tx, input.subjectId, columns.kind, columns),
          status: "published",
          publishedAt: new Date(),
        })
        .returning({ id: resources.id });
      await claimAddress(tx, { subjectId: input.subjectId, slug: columns.slug });
      await tx.insert(resourceFiles).values(
        files.map((file, position) => ({
          resourceId: row.id,
          position,
          kind: fileCheck.kind,
          storageKey: file.storageKey,
          url: file.url,
          name: file.name,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          width: fileCheck.kind === "image" ? file.width : null,
          height: fileCheck.kind === "image" ? file.height : null,
        })),
      );
      // Its files now belong to the resource; this removes only the rows.
      await tx.delete(submissions).where(eq(submissions.id, id));
      return row.id;
    });
    // Filed (moved to its public, readable key) before answering, not after: a student's files under submissions/
    // aren't served on the public files domain, so the published page needs the filed links. Any file that fails
    // is tried again once the response has gone.
    if (storageReady()) {
      try {
        const filed = await fileResource(resourceId);
        if (filed.failed.length) fileLater(resourceId);
      } catch (error) {
        console.error("[submissions] Approved, but filing its files failed; trying again later", { resourceId, error });
        fileLater(resourceId);
      }
    }

    return { id: resourceId };
  },
);

/**
 * Takes a submission off the queue and deletes its files from storage, the
 * way deleting a paper does. Nothing public changes, so the cache stays.
 */
export const rejectSubmission = adminAction(
  z.object({ id: z.uuid() }),
  async ({ id }) => {
    const stored = await db.transaction(async (tx) => {
      const files = await tx
        .select({ key: submissionFiles.storageKey, url: submissionFiles.url })
        .from(submissionFiles)
        .where(eq(submissionFiles.submissionId, id));
      const [row] = await tx.delete(submissions).where(eq(submissions.id, id)).returning({ id: submissions.id });
      if (!row) throw new ActionError(gone);
      return files;
    });
    // Stored files go after the rows are gone; a failure only leaves an orphan file.
    after(() => deleteStoredFiles(stored));
    return null;
  },
  { invalidate: false },
);
