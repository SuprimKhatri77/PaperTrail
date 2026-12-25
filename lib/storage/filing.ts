import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { programs, resourceFiles, resources, schoolClasses, subjects, universities } from "@/lib/db/schema";
import { type FilePlace, storedFileKey, storedFileName } from "./file-key";
import { copyFile, deleteR2Files, publicFileUrl, putFile, statFile, inThisBucket } from "./r2";

/*
 * Filing: once a paper or note is saved, its files move from where the upload
 * left them (incoming/<uuid>.pdf, submissions/…, or UploadThing for files
 * from before R2) to a key named after the catalog (lib/storage/file-key.ts),
 * stored with a readable download name.
 *
 * Each file is copied, checked (same size), then its row is pointed at the
 * new key, and only then is the old R2 copy deleted. Until that update the
 * old key keeps working, so a filing that fails halfway leaves every file
 * readable; run it again to finish. UploadThing copies are never deleted
 * here: they go when UploadThing is switched off.
 */

export async function placeOf(resourceId: string): Promise<FilePlace | null> {
  const [row] = await db
    .select({
      resource: { id: resources.id, slug: resources.slug, title: resources.title, kind: resources.kind },
      subject: { slug: subjects.slug, name: subjects.name },
      program: { slug: programs.slug, shortName: programs.shortName },
      university: { slug: universities.slug, shortName: universities.shortName },
      schoolClass: { slug: schoolClasses.slug },
    })
    .from(resources)
    .innerJoin(subjects, eq(subjects.id, resources.subjectId))
    .leftJoin(programs, eq(programs.id, subjects.programId))
    .leftJoin(universities, eq(universities.id, programs.universityId))
    .leftJoin(schoolClasses, eq(schoolClasses.id, subjects.classId))
    .where(eq(resources.id, resourceId));
  return row ?? null;
}

/** The bytes of a file still on UploadThing, checked against the size on record. */
async function fetchOldFile(url: string, sizeBytes: number) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`UploadThing answered HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== sizeBytes) throw new Error(`Got ${bytes.byteLength} bytes, expected ${sizeBytes}`);
  return bytes;
}

export type FilingResult = { filed: number; already: number; failed: { key: string; error: string }[] };

/**
 * Files every file of one resource that isn't under its readable key yet.
 * `onChanged` runs if any row changed (to refresh cached pages).
 */
export async function fileResource(
  resourceId: string,
  { onChanged }: { onChanged?: () => void } = {},
): Promise<FilingResult> {
  const result: FilingResult = { filed: 0, already: 0, failed: [] };
  const place = await placeOf(resourceId);
  if (!place) return result;
  const files = await db
    .select()
    .from(resourceFiles)
    .where(eq(resourceFiles.resourceId, resourceId))
    .orderBy(asc(resourceFiles.position));

  for (const file of files) {
    const target = storedFileKey(place, file);
    if (file.storageKey === target) {
      result.already++;
      continue;
    }
    try {
      const downloadName = storedFileName(place, file);
      const inBucket = inThisBucket(file.storageKey, file.url);
      if (inBucket) {
        await copyFile(file.storageKey, target, { contentType: file.mimeType, downloadName });
      } else {
        await putFile(target, await fetchOldFile(file.url, file.sizeBytes), {
          contentType: file.mimeType,
          downloadName,
        });
      }
      const stat = await statFile(target);
      if (stat?.size !== file.sizeBytes)
        throw new Error(`The copy has ${stat?.size ?? "no"} bytes, expected ${file.sizeBytes}`);

      const [moved] = await db
        .update(resourceFiles)
        .set({ storageKey: target, url: publicFileUrl(target), name: downloadName })
        .where(and(eq(resourceFiles.id, file.id), eq(resourceFiles.storageKey, file.storageKey)))
        .returning({ id: resourceFiles.id });
      if (!moved) {
        // Deleted meanwhile, or filed by another run: keep the copy only if the row now uses it.
        const [now] = await db
          .select({ key: resourceFiles.storageKey })
          .from(resourceFiles)
          .where(eq(resourceFiles.id, file.id));
        if (now?.key !== target) await deleteR2Files([target]);
        continue;
      }
      result.filed++;
      if (inBucket) await deleteR2Files([file.storageKey]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[storage] Could not file a stored file", { resourceId, key: file.storageKey, error: message });
      result.failed.push({ key: file.storageKey, error: message });
    }
  }
  if (result.filed) {
    try {
      onChanged?.();
    } catch (error) {
      console.error("[storage] Filed, but could not refresh cached pages", { resourceId, error });
    }
  }
  return result;
}
