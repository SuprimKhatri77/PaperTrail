"use client";

/*
 * Whether this browser has any saved document (a proposal, report or presentation), for the site navigation's
 * "My documents" link. Kept apart from storage.ts so every page doesn't load the drafts' schemas: it only counts keys.
 * It never creates the database: a visitor who never opened a tool gets no database from merely browsing.
 */

/** Keeps the site's old name (PaperTrail): a new name would open an empty database and hide saved drafts. */
export const dbName = "papertrail-project-docs";
/** Each proposal and report under "draft:" and its id. */
export const draftPrefix = "draft:";
/** The Slides tool's presentations, each under "presentation:" and its id. */
export const presentationPrefix = "presentation:";
/** Keys from before there could be several of each (storage.ts moves them under the prefixes on first read). */
const oldKeys = ["current", "report", "presentation"];

/** Whether the database exists, without creating it; null where the browser can't say (Firefox before 126). */
async function exists(): Promise<boolean | null> {
  if (typeof indexedDB.databases !== "function") return null;
  const all = await indexedDB.databases();
  return all.some((db) => db.name === dbName);
}

export async function hasSavedDocuments(): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    if ((await exists()) === false) return false;
    return await new Promise<boolean>((resolve) => {
      const request = indexedDB.open(dbName);
      // Opening one that didn't exist (only where `exists` couldn't tell): leave it empty and abort, so none is made.
      request.onupgradeneeded = () => request.transaction?.abort();
      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("drafts")) {
          db.close();
          resolve(false);
          return;
        }
        const store = db.transaction("drafts", "readonly").objectStore("drafts");
        const ranges = [draftPrefix, presentationPrefix].map((prefix) => IDBKeyRange.bound(prefix, `${prefix}\uffff`));
        const counts = [...ranges, ...oldKeys.map((key) => IDBKeyRange.only(key))].map((range) => store.count(range));
        store.transaction.oncomplete = () => {
          db.close();
          resolve(counts.some((count) => count.result > 0));
        };
        store.transaction.onerror = () => {
          db.close();
          resolve(false);
        };
      };
    });
  } catch {
    return false;
  }
}
