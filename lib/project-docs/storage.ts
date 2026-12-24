"use client";

import type { ImageType, StoredImage } from "./images";
import { type DocKind, docKinds, imageIdsOf, type ProjectDoc, projectDocSchema } from "./model";
import { type Deck, deckSchema, type Presentation, presentationImageIds, presentationSchema } from "./slides";

/*
 * Where drafts live between visits: IndexedDB in the student's browser (no
 * account needed). One draft per kind (the proposal and the report), which
 * kind was open last, the report's defense slides (slides.ts), the Slides
 * tool's own presentations, and the images
 * the drafts use, which are too big for localStorage. Nothing here reaches the
 * server.
 */

/** Keeps the site's old name (PaperTrail): a new name would open an empty database and hide saved drafts. */
const dbName = "papertrail-project-docs";
/** The proposal keeps the key it had before reports existed, so earlier drafts still open. */
const draftKeys: Record<DocKind, string> = { proposal: "current", report: "report" };
const lastKindKey = "last-kind";
/** The slides keep no images of their own: a figure's slide shows the report's, by the figure's id. */
const deckKey = "slides";
/**
 * The Slides tool's presentations, apart from the defense slides (neither tool
 * overwrites the other): each under "presentation:" and its id. The one saved
 * before there could be several sits under "presentation" until it moves over.
 */
const presentationPrefix = "presentation:";
const oldPresentationKey = "presentation";
/** The id the old presentation gets: the same in every tab, so two tabs moving it at once make one, not two. */
const oldPresentationId = "first";

/**
 * The database, opened once and kept open. A save made as the page goes away
 * (a reload, a closed tab: save-on-leave.ts) must start its transaction at
 * once: waiting for an open to finish, the page is gone first and the save
 * never happens.
 */
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("drafts");
      request.result.createObjectStore("images", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      // A newer version opening in another tab, or the browser closing the database: open again next time.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      db.onclose = () => {
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

/**
 * One request in its own transaction. Writes resolve only when the
 * transaction commits: a full disk shows up as an abort after the request
 * itself succeeded, and that must not read as "saved".
 */
async function run<T>(
  store: "drafts" | "images",
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return await new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = work(transaction.objectStore(store));
    const fail = () => reject(transaction.error ?? request.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = fail;
    transaction.onerror = fail;
    // Its one request is made: commit now rather than when the page is next idle, which, as the page goes away, is
    // never (older browsers without commit() commit on their own).
    transaction.commit?.();
    if (mode === "readonly") request.onsuccess = () => resolve(request.result);
    else transaction.oncomplete = () => resolve(request.result);
  });
}

/** The saved draft of `kind`, or null when there is none (or it no longer reads as one). */
export async function loadDraft(kind: DocKind): Promise<ProjectDoc | null> {
  const value = await run("drafts", "readonly", (store) => store.get(draftKeys[kind]));
  const parsed = projectDocSchema.safeParse(value);
  return parsed.success && parsed.data.kind === kind ? parsed.data : null;
}

/** Saves the draft in its kind's place. (Which kind is open is saved apart, by saveLastKind.) */
export async function saveDraft(doc: ProjectDoc) {
  await run("drafts", "readwrite", (store) => store.put(doc, draftKeys[doc.kind]));
}

/** The saved slides, or null when there are none (or they no longer read as a deck). */
export async function loadDeck(): Promise<Deck | null> {
  const value = await run("drafts", "readonly", (store) => store.get(deckKey));
  const parsed = deckSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function saveDeck(deck: Deck) {
  await run("drafts", "readwrite", (store) => store.put(deck, deckKey));
}

export type SavedPresentation = Presentation & { id: string };

/**
 * The student's presentations, the last edited first. The one saved before
 * there could be several moves under its own key first (it stays where it was
 * if that fails, and moves next time).
 */
export async function listPresentations(): Promise<SavedPresentation[]> {
  const old = presentationSchema.safeParse(await run("drafts", "readonly", (store) => store.get(oldPresentationKey)));
  if (old.success) {
    await savePresentation({ ...old.data, id: oldPresentationId });
    await run("drafts", "readwrite", (store) => store.delete(oldPresentationKey));
  }
  const values = await run<unknown[]>("drafts", "readonly", (store) =>
    store.getAll(IDBKeyRange.bound(presentationPrefix, `${presentationPrefix}\uffff`)),
  );
  return values
    .map((value) => presentationSchema.safeParse(value))
    .flatMap((parsed) => (parsed.success && parsed.data.id ? [{ ...parsed.data, id: parsed.data.id }] : []))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One of the student's presentations, or null when it isn't in this browser (or no longer reads as one). */
export async function loadPresentation(id: string): Promise<SavedPresentation | null> {
  if (id === oldPresentationId) await listPresentations();
  const parsed = presentationSchema.safeParse(
    await run("drafts", "readonly", (store) => store.get(presentationPrefix + id)),
  );
  return parsed.success ? { ...parsed.data, id } : null;
}

export async function savePresentation(presentation: Presentation) {
  if (!presentation.id) throw new Error("A presentation needs its id to be saved");
  const id = presentation.id;
  await run("drafts", "readwrite", (store) => store.put(presentation, presentationPrefix + id));
}

export async function deletePresentation(id: string) {
  await run("drafts", "readwrite", (store) => store.delete(presentationPrefix + id));
}

/** The kind the student had open last (the proposal for a first visit). */
export async function loadLastKind(): Promise<DocKind> {
  const value = await run("drafts", "readonly", (store) => store.get(lastKindKey));
  return docKinds.includes(value) ? value : "proposal";
}

export async function saveLastKind(kind: DocKind) {
  await run("drafts", "readwrite", (store) => store.put(kind, lastKindKey));
}

/**
 * Image ids the saved drafts and presentations use, so pruning one kind's
 * images never drops the other's. Null when a saved draft or presentation
 * doesn't read as one (from a newer version, say): then nobody can tell which
 * images it needs, so keep them all.
 */
export async function imagesInDrafts(): Promise<Set<string> | null> {
  const ids = new Set<string>();
  for (const kind of docKinds) {
    const value = await run("drafts", "readonly", (store) => store.get(draftKeys[kind]));
    if (value === undefined) continue;
    const parsed = projectDocSchema.safeParse(value);
    if (!parsed.success) return null;
    for (const id of imageIdsOf(parsed.data)) ids.add(id);
  }
  // The Slides tool's presentations, read as they are saved (not through listPresentations, which skips the ones it
  // can't read and moves the old one): one that can't be read may hold pictures.
  const saved = [
    await run("drafts", "readonly", (store) => store.get(oldPresentationKey)),
    ...(await run<unknown[]>("drafts", "readonly", (store) =>
      store.getAll(IDBKeyRange.bound(presentationPrefix, `${presentationPrefix}\uffff`)),
    )),
  ].filter((value) => value !== undefined);
  for (const value of saved) {
    const parsed = presentationSchema.safeParse(value);
    if (!parsed.success) return null;
    for (const id of presentationImageIds(parsed.data)) ids.add(id);
  }
  return ids;
}

export async function loadImages(): Promise<Map<string, StoredImage>> {
  const all = await run<StoredImage[]>("images", "readonly", (store) => store.getAll());
  return new Map(all.map((image) => [image.id, image]));
}

/** The images with these ids that are stored (one request each: a transaction commits after its single request). */
export async function loadImagesById(ids: readonly string[]): Promise<Map<string, StoredImage>> {
  const images = new Map<string, StoredImage>();
  for (const id of ids) {
    const image = await run<StoredImage | undefined>("images", "readonly", (store) => store.get(id));
    if (image) images.set(id, image);
  }
  return images;
}

export async function putImage(image: StoredImage) {
  await run("images", "readwrite", (store) => store.put(image));
}

/**
 * Drops images no document uses any more (a removed figure, a replaced
 * logo). `keep` must include every draft's images (imagesInDrafts), plus
 * those of a document not saved yet.
 */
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
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type === "png" ? "image/png" : "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("This browser can't process images.");
  return { id, type, width: canvas.width, height: canvas.height, data: new Uint8Array(await blob.arrayBuffer()) };
}
