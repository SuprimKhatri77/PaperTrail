import "server-only";

import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";

import { getAdminSession } from "@/lib/auth/session";
import { uploadLimits } from "@/lib/catalog/schemas";
import { db } from "@/lib/db";
import { pendingUploads } from "@/lib/db/schema";

const f = createUploadthing();

// UploadThing needs literal sizes; these match uploadLimits, which the
// create action enforces again from the stored file sizes.
const imageLimit = {
  maxFileSize: "8MB",
  maxFileCount: uploadLimits.maxImagesPerResource,
} as const;

/**
 * Files for papers and notes: one PDF, or scanned pages as images.
 * Whether a set mixes the two is checked when the resource is created.
 */
export const fileRouter = {
  resourceFiles: f({
    "application/pdf": { maxFileSize: "32MB", maxFileCount: 1 },
    "image/jpeg": imageLimit,
    "image/png": imageLimit,
    "image/webp": imageLimit,
  })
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
} satisfies FileRouter;

export type AppFileRouter = typeof fileRouter;
