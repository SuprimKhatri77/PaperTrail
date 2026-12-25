"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { assertSubjectExists, claimAddress, recordAddressChange, resourceColumns } from "@/lib/admin/resource-columns";
import { checkFileSet } from "@/lib/catalog/files";
import { defaultOrderIds, joiningPosition, lockResourceList, writeResourceOrder } from "@/lib/catalog/resource-order";
import { resourceInput, slugInput } from "@/lib/catalog/schemas";
import { uploadLimits } from "@/lib/catalog/upload-limits";
import { db } from "@/lib/db";
import { pendingUploads, resourceFiles, resourceKind, resources } from "@/lib/db/schema";
import { fileLater } from "@/lib/storage/file-later";
import { deleteStoredFiles } from "@/lib/storage/server";

const fileKeys = z
  .array(z.string().min(1).max(200))
  .min(1, "Add a PDF or at least one image.")
  .max(uploadLimits.maxImagesPerResource);

/**
 * Pixel size of each image, by storage key, measured in the browser before
 * saving. Only used to reserve the page's space while it loads.
 */
const pixels = z.number().int().min(1).max(50_000);
const imageSizes = z.record(z.string().max(200), z.object({ width: pixels, height: pixels })).optional();

/**
 * The subject's paper for the same years and exam, or its syllabus for the same year: the upload form stays open after
 * each upload, so the same file is easy to send twice. Notes are left alone (two notes on one unit are fine).
 */
async function sameResource(input: z.output<typeof resourceInput>) {
  if (input.kind === "note") return null;
  const yearFrom = input.kind === "question_paper" ? (input.yearFrom ?? null) : null;
  const exam = input.kind === "question_paper" ? (input.examLabel ?? "").trim().toLowerCase() : "";
  const [row] = await db
    .select({ id: resources.id, title: resources.title, status: resources.status })
    .from(resources)
    .where(
      and(
        eq(resources.subjectId, input.subjectId),
        eq(resources.kind, input.kind),
        input.year == null ? isNull(resources.year) : eq(resources.year, input.year),
        yearFrom == null ? isNull(resources.yearFrom) : eq(resources.yearFrom, yearFrom),
        sql`lower(trim(coalesce(${resources.examLabel}, ''))) = ${exam}`,
      ),
    )
    .limit(1);
  return row ?? null;
}

export const createResource = adminAction(
  z.intersection(resourceInput, z.object({ fileKeys, imageSizes, allowDuplicate: z.boolean().optional() })),
  async (input, { userId }) => {
    await assertSubjectExists(input.subjectId);

    if (!input.allowDuplicate) {
      const same = await sameResource(input);
      if (same) {
        const where = same.status === "published" ? "already on this subject" : "already on this subject as a draft";
        // On "duplicate", so the form offers to upload it anyway.
        throw new ActionError(`“${same.title}” is ${where}.`, { duplicate: same.id });
      }
    }

    // Only files this admin uploaded and that are not attached yet.
    const keys = [...new Set(input.fileKeys)];
    const pending = await db
      .select()
      .from(pendingUploads)
      .where(and(inArray(pendingUploads.storageKey, keys), eq(pendingUploads.uploadedBy, userId)));
    if (pending.length !== keys.length) {
      // On fileKeys, so the form forgets these uploads and uploads the files again on the next save.
      const message = "Some files didn't finish uploading, or expired. Save again to upload them again.";
      throw new ActionError(message, { fileKeys: message });
    }
    const ordered = keys.map((key) => pending.find((file) => file.storageKey === key)!);
    const fileCheck = checkFileSet(ordered);
    if (!fileCheck.ok) throw new ActionError(fileCheck.error);

    const columns = await resourceColumns(input);
    const published = input.status === "published";

    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(resources)
        .values({
          ...columns,
          subjectId: input.subjectId,
          position: await joiningPosition(tx, input.subjectId, columns.kind, columns),
          status: input.status,
          publishedAt: published ? new Date() : null,
        })
        .returning({ id: resources.id });
      await claimAddress(tx, { subjectId: input.subjectId, slug: columns.slug });

      await tx.insert(resourceFiles).values(
        ordered.map((file, position) => ({
          resourceId: row.id,
          position,
          kind: fileCheck.kind,
          storageKey: file.storageKey,
          url: file.url,
          name: file.name,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          ...(fileCheck.kind === "image" ? input.imageSizes?.[file.storageKey] : undefined),
        })),
      );
      // Claim the uploads. Fewer rows than keys means the daily cleanup took
      // some in the meantime and their files are gone: undo the insert.
      const claimed = await tx
        .delete(pendingUploads)
        .where(inArray(pendingUploads.storageKey, keys))
        .returning({ key: pendingUploads.storageKey });
      if (claimed.length !== keys.length) {
        throw new ActionError("Some files expired before they were saved. Remove them and upload again.");
      }
      return row.id;
    });
    fileLater(id);

    return { id, title: columns.title };
  },
);

/**
 * Saves a paper's details. Its page address stays as it is (fixing the years
 * must not break shared links), unless the admin types a new one in `slug`;
 * a changed address, or a move to another subject, redirects from the old one.
 */
export const updateResource = adminAction(
  z.intersection(resourceInput, z.object({ id: z.uuid(), slug: slugInput.optional() })),
  async (input) => {
    const [existing] = await db
      .select({
        subjectId: resources.subjectId,
        kind: resources.kind,
        slug: resources.slug,
        status: resources.status,
        publishedAt: resources.publishedAt,
      })
      .from(resources)
      .where(eq(resources.id, input.id));
    if (!existing) throw new ActionError("This paper or note no longer exists.");
    if (existing.subjectId !== input.subjectId) await assertSubjectExists(input.subjectId);

    const columns = await resourceColumns(input, input.id, input.slug ?? existing.slug);
    if (input.slug && columns.slug !== input.slug) {
      const message = "Another paper or note in this subject has this address. Pick another.";
      throw new ActionError(message, { slug: message });
    }
    const publishedNow = input.status === "published";
    // Moved to another subject or kind: it joins that list like a new upload.
    const moved = existing.subjectId !== input.subjectId || existing.kind !== columns.kind;
    await db.transaction(async (tx) => {
      const position = moved ? await joiningPosition(tx, input.subjectId, columns.kind, columns) : undefined;
      await tx
        .update(resources)
        .set({
          ...columns,
          subjectId: input.subjectId,
          ...(position === undefined ? {} : { position }),
          status: input.status,
          publishedAt: publishedNow ? (existing.publishedAt ?? new Date()) : null,
        })
        .where(eq(resources.id, input.id));
      await recordAddressChange(
        tx,
        input.id,
        { subjectId: existing.subjectId, slug: existing.slug },
        { subjectId: input.subjectId, slug: columns.slug },
      );
    });
    return { id: input.id, slug: columns.slug };
  },
);

export const setResourceStatus = adminAction(
  z.object({ id: z.uuid(), status: z.enum(["draft", "published"]) }),
  async ({ id, status }) => {
    const [row] = await db
      .update(resources)
      .set({ status, publishedAt: status === "published" ? new Date() : null })
      .where(eq(resources.id, id))
      .returning({ id: resources.id });
    if (!row) throw new ActionError("This paper or note no longer exists.");
    return null;
  },
);

const orderList = z.object({ subjectId: z.uuid(), kind: z.enum(resourceKind.enumValues) });

/** The ids in one subject's list of a kind, locked until the transaction ends. */
async function lockList(tx: Pick<typeof db, "select" | "execute">, { subjectId, kind }: z.output<typeof orderList>) {
  await lockResourceList(tx, subjectId, kind);
  const rows = await tx
    .select({ id: resources.id })
    .from(resources)
    .where(and(eq(resources.subjectId, subjectId), eq(resources.kind, kind)))
    .for("update");
  return new Set(rows.map((row) => row.id));
}

/** Saves the order of a subject's papers, notes or syllabi, dragged in the admin. */
export const reorderResources = adminAction(
  z.intersection(orderList, z.object({ ids: z.array(z.uuid()).min(1).max(500) })),
  async ({ ids, ...list }) => {
    await db.transaction(async (tx) => {
      const current = await lockList(tx, list);
      // The whole list, each once: anything else means it changed since the page loaded.
      const same =
        new Set(ids).size === ids.length && ids.length === current.size && ids.every((id) => current.has(id));
      if (!same) {
        throw new ActionError("This list changed since the page loaded. It now shows the latest; drag again.");
      }
      await writeResourceOrder(tx, ids);
    });
    return null;
  },
);

/** Puts a list back in the default order (newest year first, notes by unit); returns it. */
export const resetResourceOrder = adminAction(orderList, async (list) => {
  return db.transaction(async (tx) => {
    await lockList(tx, list);
    const ids = await defaultOrderIds(tx, list.subjectId, list.kind);
    await writeResourceOrder(tx, ids);
    return { ids };
  });
});

export const deleteResource = adminAction(z.object({ id: z.uuid() }), async ({ id }) => {
  const stored = await db.transaction(async (tx) => {
    const files = await tx
      .select({ key: resourceFiles.storageKey, url: resourceFiles.url })
      .from(resourceFiles)
      .where(eq(resourceFiles.resourceId, id));
    const [row] = await tx.delete(resources).where(eq(resources.id, id)).returning({ id: resources.id });
    if (!row) throw new ActionError("This paper or note was already deleted.");
    return files;
  });
  // Stored files go after the rows are gone; a failure only leaves an orphan file.
  after(() => deleteStoredFiles(stored));
  return null;
});
