"use client";

import type { ImageType, StoredImage } from "./images";
import { type DocKind, imageIdsOf, type ProjectDoc, projectDocSchema } from "./model";
import { type Deck, deckSchema, type Presentation, presentationImageIds, presentationSchema } from "./slides";

/*
 * Where drafts live between visits: IndexedDB in the student's browser (no
 * account needed). The student's proposals and reports, each under its id,
 * each report's defense slides (slides.ts), the Slides tool's own
 * presentations, and the images the drafts use, which are too big for
 * localStorage. Nothing here reaches the server.
 */

/** Keeps the site's old name (PaperTrail): a new name would open an empty database and hide saved drafts. */
const dbName = "papertrail-project-docs";
/** Each proposal and report under "draft:" and its id. */
const draftPrefix = "draft:";
/** Each report's defense slides under "slides:" and the report's id. They keep no images of their own: a figure's slide shows the report's, by the figure's id. */
const deckPrefix = "slides:";
/**
 * Before there could be several, there was one draft of each kind (the proposal under "current", the key it had
 * before reports existed), the report's slides under "slides", and the kind open last. They move once (migrate) to
 * these ids: the same in every tab, so two tabs moving them at once make one draft each, not two.
 */
const oldKeys = [
  { key: "current", to: `${draftPrefix}proposal` },
  { key: "report", to: `${draftPrefix}report` },
  { key: "slides", to: `${deckPrefix}report` },
] as const;
const oldLastKindKey = "last-kind";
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

let migrating: Promise<void> | null = null;

/**
 * Moves the single drafts of before (oldKeys) to their ids, in one transaction: readwrite transactions on a store run
 * one at a time, across tabs too, so no tab can read an old key another tab is moving. Values move as they are, read
 * or not (one from a newer version must not be lost), and never over a draft already there: a tab of the old version
 * still open may save under an old key again, and that copy then becomes a draft of its own. Once per page; again
 * after a failure.
 */
function migrate(): Promise<void> {
  migrating ??= (async () => {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("drafts", "readwrite");
      const store = transaction.objectStore("drafts");
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction failed"));
      for (const { key, to } of oldKeys) {
        const read = store.get(key);
        read.onsuccess = () => {
          if (read.result === undefined) return;
          const taken = store.count(to);
          taken.onsuccess = () => {
            const prefix = to.slice(0, to.indexOf(":") + 1);
            store.put(read.result, taken.result === 0 ? to : prefix + crypto.randomUUID());
            store.delete(key);
          };
        };
      }
      store.delete(oldLastKindKey);
    });
  })().catch((error: unknown) => {
    migrating = null;
    throw error;
  });
  return migrating;
}

/** Every value saved under `prefix`, with the rest of its key, in one transaction. */
async function entries(prefix: string): Promise<{ id: string; value: unknown }[]> {
  const db = await open();
  return await new Promise((resolve, reject) => {
    const found: { id: string; value: unknown }[] = [];
    const transaction = db.transaction("drafts", "readonly");
    const request = transaction.objectStore("drafts").openCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(found);
      found.push({ id: String(cursor.key).slice(prefix.length), value: cursor.value });
      cursor.continue();
    };
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
  });
}

export type SavedDraft = { id: string; doc: ProjectDoc };

/** The student's proposals and reports, the last edited first (ones that no longer read as a draft left out). */
export async function listDrafts(): Promise<SavedDraft[]> {
  await migrate();
  return (await entries(draftPrefix))
    .flatMap(({ id, value }) => {
      const parsed = projectDocSchema.safeParse(value);
      return parsed.success ? [{ id, doc: parsed.data }] : [];
    })
    .sort((a, b) => b.doc.updatedAt.localeCompare(a.doc.updatedAt));
}

/** The last edited draft of `kind`, or null when there is none. */
export async function newestDraft(kind: DocKind): Promise<SavedDraft | null> {
  return (await listDrafts()).find((draft) => draft.doc.kind === kind) ?? null;
}

/** One draft, or null when it isn't in this browser (or no longer reads as one). */
export async function loadDraft(id: string): Promise<ProjectDoc | null> {
  await migrate();
  const parsed = projectDocSchema.safeParse(await run("drafts", "readonly", (store) => store.get(draftPrefix + id)));
  return parsed.success ? parsed.data : null;
}

/**
 * Saves a draft under its id. It starts its transaction at once (no migrate first): a save as the page goes away
 * can't wait, and a draft only has an id once listDrafts or loadDraft has run, or it is new.
 */
export async function saveDraft(id: string, doc: ProjectDoc) {
  await run("drafts", "readwrite", (store) => store.put(doc, draftPrefix + id));
}

/** Deletes a draft and its slides. Returns the slides as they were saved, for an Undo (restoreDraft). */
export async function deleteDraft(id: string): Promise<unknown> {
  const deck = await run("drafts", "readonly", (store) => store.get(deckPrefix + id));
  await run("drafts", "readwrite", (store) => store.delete(draftPrefix + id));
  await run("drafts", "readwrite", (store) => store.delete(deckPrefix + id));
  return deck;
}

/** Puts a deleted draft back, with the slides deleteDraft returned. */
export async function restoreDraft(id: string, doc: ProjectDoc, deck: unknown) {
  await saveDraft(id, doc);
  if (deck !== undefined) await run("drafts", "readwrite", (store) => store.put(deck, deckPrefix + id));
}

/** A report's saved slides, or null when there are none (or they no longer read as a deck). */
export async function loadDeck(reportId: string): Promise<Deck | null> {
  await migrate();
  const value = await run("drafts", "readonly", (store) => store.get(deckPrefix + reportId));
  const parsed = deckSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function saveDeck(reportId: string, deck: Deck) {
  await run("drafts", "readwrite", (store) => store.put(deck, deckPrefix + reportId));
}

/**
 * Images a deleted draft used, kept while its Undo is offered: pruning (another draft opening) mustn't drop them.
 * Counted, so two holds of one image need two releases.
 */
const held = new Map<string, number>();

/** Holds these images from pruning until the returned function is called (once). */
export function holdImages(ids: Iterable<string>): () => void {
  const list = [...ids];
  for (const id of list) held.set(id, (held.get(id) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const id of list) {
      const count = (held.get(id) ?? 1) - 1;
      if (count > 0) held.set(id, count);
      else held.delete(id);
    }
  };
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

/**
 * Image ids the saved drafts and presentations use, so pruning one kind's
 * images never drops the other's. Null when a saved draft or presentation
 * doesn't read as one (from a newer version, say): then nobody can tell which
 * images it needs, so keep them all.
 */
export async function imagesInDrafts(): Promise<Set<string> | null> {
  const ids = new Set<string>(held.keys());
  // Every draft as saved, not through listDrafts (which skips the ones it can't read), and a single draft of before
  // that a tab of the old version saved after the move.
  const drafts = [
    ...(await entries(draftPrefix)).map((entry) => entry.value),
    ...(await Promise.all(
      oldKeys
        .filter(({ to }) => to.startsWith(draftPrefix))
        .map(({ key }) => run("drafts", "readonly", (store) => store.get(key))),
    )),
  ].filter((value) => value !== undefined);
  for (const value of drafts) {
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
