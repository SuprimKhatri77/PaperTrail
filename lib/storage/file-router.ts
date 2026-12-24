import "server-only";

import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { z } from "zod";

import { getAdminSession } from "@/lib/auth/session";
import { uploadLimits } from "@/lib/catalog/upload-limits";
import { db } from "@/lib/db";
import { pendingUploads, submissionUploads } from "@/lib/db/schema";
import { consumeSubmissionUpload, tooManyMessage } from "@/lib/submissions/rate-limit";

const f = createUploadthing();

// UploadThing needs literal sizes; these match uploadLimits, which the
// create action enforces again from the stored file sizes.
const imageLimit = {
  maxFileSize: "8MB",
  maxFileCount: uploadLimits.maxImagesPerResource,
} as const;
const resourceFileTypes = {
  "application/pdf": { maxFileSize: "32MB", maxFileCount: 1 },
  "image/jpeg": imageLimit,
  "image/png": imageLimit,
  "image/webp": imageLimit,
} as const;

/**
 * Files for papers and notes: one PDF, or scanned pages as images.
 * Whether a set mixes the two is checked when the resource is created.
 */
export const fileRouter = {
  resourceFiles: f(resourceFileTypes)
    .middleware(async () => {
      const session = await getAdminSession();
      if (!session) throw new UploadThingError("Sign in as an admin to upload files.");
      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      await db
        .insert(pendingUploads)
        .values({
          storageKey: file.key,
          url: file.ufsUrl,
          name: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          uploadedBy: metadata.userId,
        })
        .onConflictDoNothing();
      return { key: file.key };
    }),

  /**
   * A paper or notes a student sends in, no account needed: the same types
   * and sizes as the admin's uploads, a per-visitor rate limit, and the
   * form's honeypot (filled in only by bots) checked before anything is
   * stored. The files wait in submission_uploads until the form is sent.
   */
  submissionFiles: f(resourceFileTypes)
    .input(z.object({ website: z.string().max(500).optional() }))
    .middleware(async ({ req, input }) => {
      if (input.website) throw new UploadThingError({ code: "BAD_REQUEST", message: "The upload did not finish." });
      const limit = await consumeSubmissionUpload(req.headers);
      if (!limit.allowed) throw new UploadThingError({ code: "FORBIDDEN", message: tooManyMessage(limit.retryAfter) });
      return {};
    })
    .onUploadComplete(async ({ file }) => {
      await db
        .insert(submissionUploads)
        .values({
          storageKey: file.key,
          url: file.ufsUrl,
          name: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        })
        .onConflictDoNothing();
      return { key: file.key };
    }),
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;
