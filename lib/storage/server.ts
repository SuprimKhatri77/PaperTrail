import "server-only";

import { UTApi } from "uploadthing/server";

let api: UTApi | undefined;

/** Deletes stored files; failures are logged, not thrown (rows are already gone). */
export async function deleteStoredFiles(keys: string[]) {
  if (keys.length === 0) return;
  try {
    api ??= new UTApi();
    await api.deleteFiles(keys);
  } catch (error) {
    console.error("[storage] Could not delete files", { count: keys.length, error });
  }
}
