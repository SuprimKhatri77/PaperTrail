import "server-only";

import { randomUUID } from "node:crypto";

import { UTApi } from "uploadthing/server";

import { extensionFor } from "./file-key";
import { hasRoomFor, storageFullMessage } from "./quota";
import { deleteR2Files, inThisBucket, publicFileUrl, putFile, signedFileUrl, storageReady } from "./r2";

let uploadThing: UTApi | undefined;

/**
 * A link an admin can open a file by, before it's public: a few minutes' signed link for one in this bucket (the
 * files domain refuses students' unapproved files), its own link for anything else (UploadThing, or no R2 set up).
 */
export async function adminFileHref(file: { storageKey: string; url: string }) {
  if (!storageReady() || !inThisBucket(file.storageKey, file.url)) return file.url;
  return signedFileUrl(file.storageKey, 30 * 60);
}

/**
 * Deletes stored files, on R2 or (files from before the move) UploadThing.
 * Failures are logged, not thrown; the result says whether storage confirmed
 * every delete, for callers that can retry.
 */
export async function deleteStoredFiles(files: { key: string; url: string }[]): Promise<boolean> {
  if (files.length === 0) return true;
  const onR2 = files.filter((file) => inThisBucket(file.key, file.url)).map((file) => file.key);
  const onUploadThing = files.filter((file) => !inThisBucket(file.key, file.url)).map((file) => file.key);
  const [r2, old] = await Promise.all([
    onR2.length ? deleteR2Files(onR2).catch(() => false) : true,
    onUploadThing.length ? deleteUploadThingFiles(onUploadThing) : true,
  ]);
  if (!r2) console.error("[storage] R2 did not confirm the delete", { count: onR2.length });
  return r2 && old;
}

async function deleteUploadThingFiles(keys: string[]) {
  try {
    uploadThing ??= new UTApi();
    const { success } = await uploadThing.deleteFiles(keys);
    if (!success) console.error("[storage] UploadThing did not confirm the delete", { count: keys.length });
    return success;
  } catch (error) {
    console.error("[storage] Could not delete files on UploadThing", { count: keys.length, error });
    return false;
  }
}

/**
 * Stores a file the server has in hand (e.g. a PDF the admin's agent
 * fetched), like an admin's upload: under incoming/, until it is filed.
 */
export async function storeFile(file: File): Promise<{ key: string; url: string; name: string; size: number }> {
  const extension = extensionFor(file.type);
  if (!extension) throw new Error(`Storage takes PDFs and images, not ${file.type || "this file"}`);
  if (!(await hasRoomFor(file.size))) throw new Error(storageFullMessage);
  const key = `incoming/${randomUUID()}.${extension}`;
  await putFile(key, file, { contentType: file.type });
  return { key, url: publicFileUrl(key), name: file.name, size: file.size };
}
