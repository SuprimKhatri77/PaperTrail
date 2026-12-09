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
