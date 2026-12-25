import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { uploadLimits } from "@/lib/catalog/upload-limits";
import { db } from "@/lib/db";
import { pendingUploads, submissionUploads } from "@/lib/db/schema";
import { consumeSubmissionBytes, tooManyMessage } from "@/lib/submissions/rate-limit";
import {
  noteUnfinishedStudentBytes,
  studentHasRoomFor,
  studentStorageBusyMessage,
} from "@/lib/submissions/student-storage";
import { extensionFor } from "./file-key";
import { hasRoomFor, storageFullMessage } from "./quota";
import { copyFile, deleteR2Files, publicFileUrl, readFileStart, signedUploadUrl, statFile } from "./r2";
import { looksLike } from "./sniff";

/*
 * Uploads go from the browser straight to R2, never through this server:
 *
 *   1. sign: the browser names its files (type and size); the server checks
 *      who is asking and the limits, and answers a key under uploads/ and a
 *      signed PUT URL for each. The signature covers the type and exact size.
 *   2. The browser PUTs each file to its URL.
 *   3. complete: the server checks each file really arrived, with an allowed
 *      size and type, and that its first bytes are what the type says. Only
 *      then is it moved out of uploads/ and recorded (pending_uploads or
 *      submission_uploads), so a paper can only be saved from files that
 *      passed. A file that fails is deleted. One never completed stays in
 *      uploads/, which the bucket's lifecycle rule empties after a day.
 *
 * An admin's files wait under incoming/, a student's under submissions/,
 * until they are saved into a paper or note and filed under a readable name
 * (lib/storage/filing.ts). Unsaved ones are cleaned up after a day.
 */

export type UploadRoute = "resource" | "submission";

/** Where the browser PUTs a file, before it is checked. The bucket deletes what is left here after a day. */
const unchecked: Record<UploadRoute, string> = { resource: "uploads/resource/", submission: "uploads/submission/" };
/** Where a checked file waits until it is saved into a paper or note and filed. */
const checkedPrefix: Record<UploadRoute, string> = { resource: "incoming/", submission: "submissions/" };

const allowedTypes: readonly string[] = [...uploadLimits.pdfMimeTypes, ...uploadLimits.imageMimeTypes];

function maxBytesFor(type: string) {
  return (uploadLimits.pdfMimeTypes as readonly string[]).includes(type)
    ? uploadLimits.pdfMaxBytes
    : uploadLimits.imageMaxBytes;
}

export class UploadRefused extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export const signInput = z.object({
  files: z
    .array(
      z.object({
        type: z.string().max(100),
        size: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(uploadLimits.maxImagesPerResource),
});

/**
 * Step 1: a key and a signed PUT URL for each file, in the same order. A
 * student's files also have to fit the visitor's hourly bytes and the budget
 * for files waiting for review (`headers` say who the visitor is).
 */
export async function signUploads(
  route: UploadRoute,
  files: z.output<typeof signInput>["files"],
  { headers = new Headers() }: { headers?: Headers } = {},
) {
  for (const file of files) {
    if (!allowedTypes.includes(file.type))
      throw new UploadRefused("Only PDFs and JPEG, PNG or WebP images can be uploaded.");
    if (file.size > maxBytesFor(file.type)) {
      throw new UploadRefused(
        `Files can be up to ${maxBytesFor(file.type) / 1024 / 1024} MB for ${file.type === "application/pdf" ? "a PDF" : "an image"}.`,
      );
    }
  }
  if (files.some((file) => file.type === "application/pdf") && files.length > 1) {
    throw new UploadRefused("Upload one PDF, or the pages as images.");
  }
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  if (!(await hasRoomFor(bytes))) throw new UploadRefused(storageFullMessage, 507);
  if (route === "submission") {
    if (!(await studentHasRoomFor(bytes))) throw new UploadRefused(studentStorageBusyMessage, 503);
    const limit = await consumeSubmissionBytes(headers, bytes);
    if (!limit.allowed) throw new UploadRefused(tooManyMessage(limit.retryAfter), 429);
    await noteUnfinishedStudentBytes(bytes);
  }
  return Promise.all(
    files.map(async (file) => {
      const key = `${unchecked[route]}${randomUUID()}.${extensionFor(file.type)}`;
      return { key, uploadUrl: await signedUploadUrl(key, { contentType: file.type, size: file.size }) };
    }),
  );
}

/** The type an upload's key was signed for, from its extension. */
function typeOfKey(key: string) {
  return allowedTypes.find((type) => key.endsWith(`.${extensionFor(type)}`)) ?? null;
}

export const completeInput = z.object({
  files: z
    .array(
      z.object({
        key: z.string().regex(/^uploads\/(resource|submission)\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/),
        name: z.string().trim().min(1).max(300),
      }),
    )
    .min(1)
    .max(uploadLimits.maxImagesPerResource),
});

/**
 * Step 3: checks each uploaded file and records it. Resolves to the files in
 * the same order; refuses (and deletes the bad files) if any fails.
 */
export async function completeUploads(
  route: UploadRoute,
  files: z.output<typeof completeInput>["files"],
  uploadedBy: string | null,
) {
  if (files.some((file) => !file.key.startsWith(unchecked[route])))
    throw new UploadRefused("Those files are not uploads of this form.");

  const checked = await Promise.all(
    files.map(async (file) => {
      const stat = await statFile(file.key);
      if (!stat) return { ...file, size: 0, contentType: "", problem: "missing" as const };
      const fits =
        stat.contentType === typeOfKey(file.key) &&
        stat.size > 0 &&
        stat.size <= maxBytesFor(stat.contentType) &&
        looksLike(stat.contentType, await readFileStart(file.key));
      return { ...file, ...stat, problem: fits ? null : ("bad" as const) };
    }),
  );

  // Whatever arrived leaves uploads/ now (moved or deleted): no longer unfinished.
  if (route === "submission") await noteUnfinishedStudentBytes(-checked.reduce((sum, file) => sum + file.size, 0));

  const bad = checked.filter((file) => file.problem === "bad").map((file) => file.key);
  if (bad.length) {
    await deleteR2Files(bad);
    throw new UploadRefused("A file isn't the PDF or image it says it is.");
  }
  if (checked.some((file) => file.problem === "missing"))
    throw new UploadRefused("The upload did not finish. Try again.");

  // Checked: out of uploads/ (which the bucket empties daily) to where the forms save from.
  const rows = await Promise.all(
    checked.map(async (file) => {
      const storageKey = checkedPrefix[route] + file.key.slice(unchecked[route].length);
      await copyFile(file.key, storageKey, { contentType: file.contentType });
      return {
        storageKey,
        url: publicFileUrl(storageKey),
        name: file.name,
        mimeType: file.contentType,
        sizeBytes: file.size,
      };
    }),
  );
  await deleteR2Files(checked.map((file) => file.key));
  if (route === "resource") {
    if (!uploadedBy) throw new UploadRefused("Sign in as an admin to upload files.", 401);
    await db
      .insert(pendingUploads)
      .values(rows.map((row) => ({ ...row, uploadedBy })))
      .onConflictDoNothing();
  } else {
    await db.insert(submissionUploads).values(rows).onConflictDoNothing();
  }
  return rows.map((row) => ({ key: row.storageKey, name: row.name, size: row.sizeBytes }));
}
