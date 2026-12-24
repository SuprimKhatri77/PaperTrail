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
 * Before there could be several, there was one draft of each kind: the proposal under "current" (the key it had before
 * reports existed), the report under "report", and the report's slides under "slides". Each is copied once (migrate)
 * to these ids, which are the same in every tab, and stays where it was: a tab of that version still open reads only
 * those keys, and would otherwise drop the drafts' pictures as unused. "moved" records where each went and how new it
 * was, so a save that tab makes later goes into the same draft rather than a new one.
 */
const oldDrafts = [
  { key: "current", id: "proposal" },
  { key: "report", id: "report" },
] as const;
const oldDeckKey = "slides";
const movedKey = "moved";
type Moved = Partial<Record<"current" | "report" | "slides", { id: string; updatedAt: string }>>;
/** Deleted drafts under "trash:" and their id, kept a while for Undo (in any tab: their pictures aren't pruned). */
const trashPrefix = "trash:";
const trashFor = 60 * 60 * 1000;
type Trashed = { doc: unknown; deck: unknown; at: number };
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

const updatedAtOf = (value: unknown) =>
  value && typeof value === "object" && "updatedAt" in value && typeof value.updatedAt === "string"
    ? value.updatedAt
    : "";

/**
 * Copies the single drafts of before (oldDrafts) to their ids, in one transaction: readwrite transactions on a store
 * run one at a time, across tabs too, so two tabs can't both copy one. Values move as they are, read or not (one from
 * a newer version must not be lost), and never over another draft: if the id is taken, the copy gets an id of its own.
 * An old key saved again since its copy (by a tab of the old version) goes into that same draft, unless the draft was
 * changed later here. The slides go with the report they were made from. Once per page; again after a failure.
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
      // Requests in a transaction complete in the order they're made: all of these are in when the last one is.
      const read = (key: string) => store.get(key);
      const movedRead = read(movedKey);
      const olds = oldDrafts.map(({ key, id }) => ({ key, id, old: read(key), there: read(draftPrefix + id) }));
      const oldDeck = read(oldDeckKey);
      oldDeck.onsuccess = () => {
        const moved: Moved = movedRead.result && typeof movedRead.result === "object" ? { ...movedRead.result } : {};
        let changed = false;
        for (const { key, id, old, there } of olds) {
          if (old.result === undefined) continue;
          const updatedAt = updatedAtOf(old.result);
          const done = moved[key];
          if (!done) {
            const to = there.result === undefined ? id : crypto.randomUUID();
            store.put(old.result, draftPrefix + to);
            moved[key] = { id: to, updatedAt };
            changed = true;
          } else if (updatedAt !== done.updatedAt) {
            // Saved again by a tab of the old version: into its draft, unless that changed later here.
            const target = store.get(draftPrefix + done.id);
            target.onsuccess = () => {
              if (target.result === undefined || updatedAtOf(target.result) < updatedAt)
                store.put(old.result, draftPrefix + done.id);
            };
            moved[key] = { ...done, updatedAt };
            changed = true;
          }
        }
        const reportId = moved.report?.id;
        if (oldDeck.result !== undefined && reportId) {
          const updatedAt = updatedAtOf(oldDeck.result);
          const done = moved.slides;
          if (!done || updatedAt !== done.updatedAt) {
            const target = store.get(deckPrefix + reportId);
            target.onsuccess = () => {
              if (target.result === undefined || updatedAtOf(target.result) < updatedAt)
                store.put(oldDeck.result, deckPrefix + reportId);
            };
            moved.slides = { id: reportId, updatedAt };
            changed = true;
          }
        }
        if (changed) store.put(moved, movedKey);
      };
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
  await emptyTrash();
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

/**
 * Deletes a draft and its slides, into the trash for an Undo (restoreDraft): what was saved, read in the same
 * transaction, or `latest` when given (the open draft, with what was typed a moment ago).
 */
export async function deleteDraft(id: string, latest?: ProjectDoc) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite");
    const store = transaction.objectStore("drafts");
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    const doc = store.get(draftPrefix + id);
    const deck = store.get(deckPrefix + id);
    deck.onsuccess = () => {
      const kept = latest ?? doc.result;
      if (kept !== undefined)
        store.put({ doc: kept, deck: deck.result, at: Date.now() } satisfies Trashed, trashPrefix + id);
      store.delete(draftPrefix + id);
      store.delete(deckPrefix + id);
    };
  });
}

/** Puts a deleted draft back from the trash, with its slides. Its draft, or null when it's no longer there. */
export async function restoreDraft(id: string): Promise<ProjectDoc | null> {
  const db = await open();
  return await new Promise((resolve, reject) => {
    let restored: ProjectDoc | null = null;
    const transaction = db.transaction("drafts", "readwrite");
    const store = transaction.objectStore("drafts");
    transaction.oncomplete = () => resolve(restored);
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    const trashed = store.get(trashPrefix + id);
    trashed.onsuccess = () => {
      const value = trashed.result as Trashed | undefined;
      if (!value) return;
      store.put(value.doc, draftPrefix + id);
      if (value.deck !== undefined) store.put(value.deck, deckPrefix + id);
      store.delete(trashPrefix + id);
      const parsed = projectDocSchema.safeParse(value.doc);
      restored = parsed.success ? parsed.data : null;
    };
  });
}

/** Drops deleted drafts older than the time an Undo is offered for, with room to spare. */
async function emptyTrash() {
  const now = Date.now();
  for (const { id, value } of await entries(trashPrefix)) {
    const at = value && typeof value === "object" && "at" in value && typeof value.at === "number" ? value.at : 0;
    if (now - at > trashFor) await run("drafts", "readwrite", (store) => store.delete(trashPrefix + id));
  }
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
  const ids = new Set<string>();
  // Every draft as saved, not through listDrafts (which skips the ones it can't read); the deleted ones an Undo can
  // still bring back; and the single drafts of before, which a tab of that version may still be writing.
  const drafts = [
    ...(await entries(draftPrefix)).map((entry) => entry.value),
    ...(await entries(trashPrefix)).map((entry) => (entry.value as Trashed | undefined)?.doc),
    ...(await Promise.all(oldDrafts.map(({ key }) => run("drafts", "readonly", (store) => store.get(key))))),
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
