"use server";

import { and, eq, inArray, like } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";

import { ActionError, adminAction } from "@/lib/admin/action";
import { checkFileSet } from "@/lib/catalog/files";
import { defaultOrderIds, joiningPosition, lockResourceList, writeResourceOrder } from "@/lib/catalog/resource-order";
import { dedupeSlug, defaultResourceTitle, resourceSlug } from "@/lib/catalog/resources";
import { resourceInput, uploadLimits } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { pendingUploads, resourceFiles, resourceKind, resources, subjects } from "@/lib/db/schema";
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

type ResourceFields = z.output<typeof resourceInput>;

/** Title, slug and the kind-specific columns, derived the same way on create and update. */
async function resourceColumns(input: ResourceFields, excludeId?: string) {
  const isNote = input.kind === "note";
  const fields = {
    kind: input.kind,
    year: input.year ?? null,
    yearFrom: input.kind === "question_paper" ? (input.yearFrom ?? null) : null,
    examLabel: input.kind === "question_paper" ? (input.examLabel ?? null) : null,
    unitNumber: isNote ? (input.unitNumber ?? null) : null,
    unitTitle: isNote ? (input.unitTitle ?? null) : null,
    description: input.description ?? null,
  };
  const title = input.title ?? defaultResourceTitle(fields);
  const base = resourceSlug({ ...fields, title }) || "untitled";

  const taken = await db
    .select({ id: resources.id, slug: resources.slug })
    .from(resources)
    .where(and(eq(resources.subjectId, input.subjectId), like(resources.slug, `${base}%`)));
  const slug = dedupeSlug(
    base,
    taken.filter((row) => row.id !== excludeId).map((row) => row.slug),
  );

  return { ...fields, title, slug };
}

async function assertSubjectExists(subjectId: string) {
  const [subject] = await db.select({ id: subjects.id }).from(subjects).where(eq(subjects.id, subjectId));
  if (!subject)
    throw new ActionError("That subject no longer exists. Pick another one.", { subjectId: "Pick a subject" });
}

export const createResource = adminAction(
  z.intersection(resourceInput, z.object({ fileKeys, imageSizes })),
  async (input, { userId }) => {
    await assertSubjectExists(input.subjectId);

    // Only files this admin uploaded and that are not attached yet.
    const keys = [...new Set(input.fileKeys)];
    const pending = await db
      .select()
      .from(pendingUploads)
      .where(and(inArray(pendingUploads.storageKey, keys), eq(pendingUploads.uploadedBy, userId)));
    if (pending.length !== keys.length) {
      throw new ActionError("Some files did not finish uploading. Remove them and upload again.");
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

    return { id };
  },
);

export const updateResource = adminAction(z.intersection(resourceInput, z.object({ id: z.uuid() })), async (input) => {
  const [existing] = await db
    .select({
      subjectId: resources.subjectId,
      kind: resources.kind,
      status: resources.status,
      publishedAt: resources.publishedAt,
    })
    .from(resources)
    .where(eq(resources.id, input.id));
  if (!existing) throw new ActionError("This paper or note no longer exists.");
  if (existing.subjectId !== input.subjectId) await assertSubjectExists(input.subjectId);

  const columns = await resourceColumns(input, input.id);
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
  });
  return { id: input.id };
});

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
  const keys = await db.transaction(async (tx) => {
    const files = await tx
      .select({ key: resourceFiles.storageKey })
      .from(resourceFiles)
      .where(eq(resourceFiles.resourceId, id));
    const [row] = await tx.delete(resources).where(eq(resources.id, id)).returning({ id: resources.id });
    if (!row) throw new ActionError("This paper or note was already deleted.");
    return files.map((file) => file.key);
  });
  // Stored files go after the rows are gone; a failure only leaves an orphan file.
  after(() => deleteStoredFiles(keys));
  return null;
});
