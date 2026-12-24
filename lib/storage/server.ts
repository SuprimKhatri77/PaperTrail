import "server-only";

import { UTApi } from "uploadthing/server";

let api: UTApi | undefined;

/**
 * Deletes stored files. Failures are logged, not thrown; the result says
 * whether storage confirmed the delete, for callers that can retry.
 */
export async function deleteStoredFiles(keys: string[]): Promise<boolean> {
  if (keys.length === 0) return true;
  try {
    api ??= new UTApi();
    const { success } = await api.deleteFiles(keys);
    if (!success) console.error("[storage] Storage did not confirm the delete", { count: keys.length });
    return success;
  } catch (error) {
    console.error("[storage] Could not delete files", { count: keys.length, error });
    return false;
  }
}

/** Stores a file the server has in hand (e.g. a PDF the admin's agent fetched), like an upload from the browser. */
export async function storeFile(file: File): Promise<{ key: string; url: string; name: string; size: number }> {
  api ??= new UTApi();
  const result = await api.uploadFiles(file);
  if (result.error) throw new Error(`Storage refused the file: ${result.error.message}`);
  const { key, ufsUrl, name, size } = result.data;
  return { key, url: ufsUrl, name, size };
}
