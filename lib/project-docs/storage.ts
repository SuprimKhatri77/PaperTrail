"use client";

import type { ImageType, StoredImage } from "./images";
import { type ProjectDoc, projectDocSchema } from "./model";

/*
 * Where a draft lives between visits: IndexedDB in the student's browser (no
 * account needed). One current draft, plus the images it uses, which are too
 * big for localStorage. Nothing here reaches the server.
 */

const dbName = "papertrail-project-docs";
const draftKey = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("drafts");
      request.result.createObjectStore("images", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * One request in its own transaction. Writes resolve only when the
 * transaction commits: a full disk shows up as an abort after the request
 * itself succeeded, and that must not read as "saved".
 */
async function run<T>(store: "drafts" | "images", mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = work(transaction.objectStore(store));
      const fail = () => reject(transaction.error ?? request.error ?? new Error("IndexedDB transaction failed"));
      transaction.onabort = fail;
      transaction.onerror = fail;
      if (mode === "readonly") request.onsuccess = () => resolve(request.result);
      else transaction.oncomplete = () => resolve(request.result);
    });
  } finally {
    db.close();
  }
}

/** The saved draft, or null when there is none (or it no longer reads as a document). */
export async function loadDraft(): Promise<ProjectDoc | null> {
  const value = await run("drafts", "readonly", (store) => store.get(draftKey));
  const parsed = projectDocSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function saveDraft(doc: ProjectDoc) {
  await run("drafts", "readwrite", (store) => store.put(doc, draftKey));
}

export async function loadImages(): Promise<Map<string, StoredImage>> {
  const all = await run<StoredImage[]>("images", "readonly", (store) => store.getAll());
  return new Map(all.map((image) => [image.id, image]));
}

export async function putImage(image: StoredImage) {
  await run("images", "readwrite", (store) => store.put(image));
}

/** Drops images the document no longer uses (a removed figure, a replaced logo). */
export async function pruneImages(keep: ReadonlySet<string>) {
  const keys = await run<IDBValidKey[]>("images", "readonly", (store) => store.getAllKeys());
  for (const key of keys) {
    if (typeof key === "string" && !keep.has(key)) await run("images", "readwrite", (store) => store.delete(key));
  }
}

/** Longest side an image keeps; bigger photos are scaled down so drafts stay small. */
const maxSide = 2400;

/**
 * Turns a picked file into a stored image: PNG and JPEG are kept as they are
 * (when not too big); other formats, and oversized images, are redrawn as PNG
 * (or JPEG for photos) so both the preview and Word can show them.
 */
export async function imageFromFile(file: File, id: string): Promise<StoredImage> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That file isn't an image this browser can open. Use a PNG or JPEG.");
  });
  const { width, height } = bitmap;
  const keepType: ImageType | null = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : null;
  if (keepType && Math.max(width, height) <= maxSide) {
    bitmap.close();
    return { id, type: keepType, width, height, data: new Uint8Array(await file.arrayBuffer()) };
  }
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't process images.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const type: ImageType = file.type === "image/jpeg" ? "jpg" : "png";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type === "png" ? "image/png" : "image/jpeg", 0.9));
  if (!blob) throw new Error("This browser can't process images.");
  return { id, type, width: canvas.width, height: canvas.height, data: new Uint8Array(await blob.arrayBuffer()) };
}
