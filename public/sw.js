/*
 * Hernehoraa's service worker: pages and papers the student opened still open
 * on patchy data or none. Hand-written, no build step; registered in
 * production only (components/pwa/service-worker.tsx).
 *
 * - Pages: network first. A slow network (over NAV_TIMEOUT_MS) falls back to
 *   the copy saved on the last visit while the fresh one still loads into the
 *   cache; no network at all falls back to that copy, then to /offline. Only
 *   the last MAX_PAGES public pages are kept, so lists are never stale for long.
 * - Built assets (/_next/static, hashed): cache first. Icons and the manifest:
 *   from the cache, refreshed in the background.
 * - The diagram canvas's fonts (/excalidraw/fonts, copied from Excalidraw at
 *   build): cache first, in their own cache, only the ones a canvas asked for
 *   (never precached: about 13 MB in all, most of them Chinese subsets).
 * - Papers and notes (on R2's files…hernehoraa.com domain, also linked as
 *   /stored/<key>; older ones on UploadThing, also linked as /files/<app>/<key>):
 *   cache first, as CORS responses (readable, so their real size counts and
 *   opaque padding never eats the quota), capped at MAX_FILE_BYTES in all.
 * - Never touched: /admin, /api, POSTs (Server Actions), RSC requests, other
 *   origins. The browser handles those as if there were no worker.
 *
 * Bump a cache's version when what it stores changes shape; activate deletes
 * every hh-* cache that is not current. Files keep their own version so a new
 * worker does not throw away the papers a student saved.
 */

const PAGES = "hh-pages-v1";
const STATIC = "hh-static-v1";
const FILES = "hh-files-v1";
// Most of Excalidraw's font names carry a content hash; bump this if an upgrade changes one that doesn't (Liberation).
const FONTS = "hh-fonts-v1";
const CURRENT = [PAGES, STATIC, FILES, FONTS];

const OFFLINE_URL = "/offline";
const NAV_TIMEOUT_MS = 4000;
const MAX_PAGES = 40;
const MAX_STATIC = 300;
const MAX_FILES = 300;
const MAX_FONTS = 80;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
/** Bigger than any upload (PDFs are capped at 20 MB; older ones at 32 MB), so only odd files skip the cache. */
const MAX_ONE_FILE_BYTES = 40 * 1024 * 1024;

const ICONS = new Set([
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.png",
  "/favicon.ico",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
]);
const FILE_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
/** UploadThing file URLs, as stored: https://<app>.ufs.sh/f/<key>. Same pattern as lib/storage/file-href.ts. */
const UFS_FILE = /^https:\/\/([a-z0-9-]+)\.ufs\.sh\/f\/([A-Za-z0-9_-]+)$/;
const SAME_ORIGIN_FILE = /^\/files\/([a-z0-9-]+)\/([A-Za-z0-9_-]+)$/;
/** R2 files, by the bucket's domain: https://files[-<name>].hernehoraa.com/<key>. Same pattern as lib/storage/file-href.ts. */
const R2_FILE = /^https:\/\/files(?:-[a-z0-9]+)?\.hernehoraa\.com\/((?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*)$/;
const SAME_ORIGIN_STORED = /^\/stored\/((?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // The offline page, and the scripts, styles and fonts it needs to run
      // (its list of saved pages is read in the browser).
      const pages = await caches.open(PAGES);
      const response = await fetch(OFFLINE_URL, { cache: "reload" });
      if (!response.ok) throw new Error(`Offline page: HTTP ${response.status}`);
      const html = await response.clone().text();
      await pages.put(OFFLINE_URL, response);
      const statics = await caches.open(STATIC);
      await statics.addAll([...assetsOf(html), "/icon-192.png"]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith("hh-") && !CURRENT.includes(name)).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  const file = fileUrl(url);
  if (file) {
    // A byte-range request (a PDF viewer's) gets the whole file, which it accepts.
    event.respondWith(handleFile(event, file));
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/")) return;
  // Flight data for client navigations: Next keeps its own cache of it.
  if (url.searchParams.has("_rsc") || request.headers.has("RSC")) return;

  if (request.mode === "navigate") {
    event.respondWith(handlePage(event, url));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event, request, STATIC, trimStatic));
    return;
  }
  if (url.pathname.startsWith("/excalidraw/fonts/")) {
    event.respondWith(cacheFirst(event, request, FONTS, () => trim(FONTS, MAX_FONTS, Infinity)));
    return;
  }
  if (ICONS.has(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, request, STATIC));
  }
});

/* Pages ------------------------------------------------------------------ */

async function handlePage(event, url) {
  const { request } = event;
  // Search results are one-off lists: not worth a slot among the saved pages.
  const save = url.pathname !== "/search" && url.pathname !== OFFLINE_URL;
  const key = pageKey(url);

  const network = fetch(request);
  // Registered first, so it copies the response before the page reads it, and
  // waited on now, while the event is live: the save may finish after a
  // saved copy has already answered.
  event.waitUntil(
    network
      .then((response) => (save && isSavablePage(response) ? savePage(key, response.clone()) : undefined))
      .catch(() => {}),
  );

  const cache = await caches.open(PAGES);
  const saved = await cache.match(key);
  if (saved) {
    const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), NAV_TIMEOUT_MS));
    try {
      return await Promise.race([network, timeout]);
    } catch {
      return saved;
    }
  }
  try {
    return await network;
  } catch {
    return (await cache.match(OFFLINE_URL)) ?? Response.error();
  }
}

/** One entry per page: the query string matters (filters, pages), the hash does not. */
function pageKey(url) {
  return url.origin + url.pathname + url.search;
}

function isSavablePage(response) {
  return (
    response.status === 200 &&
    response.type === "basic" &&
    !response.redirected &&
    (response.headers.get("content-type") ?? "").startsWith("text/html")
  );
}

/** Saves the page with its title and time in headers, for the offline page's list. */
async function savePage(key, response) {
  const cache = await caches.open(PAGES);
  const html = await response.text();
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? "";
  const headers = new Headers(response.headers);
  // The body is stored decoded, so the network's length and encoding no longer apply.
  headers.delete("content-length");
  headers.delete("content-encoding");
  // Header values must be Latin-1; titles can hold any script.
  headers.set("x-hh-title", encodeURIComponent(title));
  headers.set("x-hh-saved-at", String(Date.now()));
  await cache.delete(key);
  await cache.put(key, new Response(html, { status: 200, headers }));
  await trim(PAGES, MAX_PAGES, Infinity, (request) => new URL(request.url).pathname === OFFLINE_URL);
}

/* Static ----------------------------------------------------------------- */

async function cacheFirst(event, request, name, trimmed) {
  const cache = await caches.open(name);
  // Hashed or versioned names: the same path is the same file, whatever the query (?dpl=…).
  const saved = await cache.match(request, { ignoreSearch: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    event.waitUntil(cache.put(request, response.clone()).then(trimmed));
  }
  return response;
}

/**
 * Keeps the newest MAX_STATIC assets, plus whatever the saved offline page
 * needs: saved first, they'd otherwise be the first to go, and without them
 * it could not list the saved pages.
 */
async function trimStatic() {
  const offline = await caches.match(OFFLINE_URL, { cacheName: PAGES });
  const needed = offline ? assetsOf(await offline.text()) : new Set();
  await trim(STATIC, MAX_STATIC, Infinity, (request) => needed.has(new URL(request.url).pathname));
}

/** The /_next/static files a page's HTML refers to (scripts, styles, fonts). */
function assetsOf(html) {
  const paths = html.match(/\/_next\/static\/[^"'\s)\\?]+/g) ?? [];
  return new Set(paths.filter((path) => /\.\w+$/.test(path)));
}

async function staleWhileRevalidate(event, request, name) {
  const network = fetch(request);
  event.waitUntil(
    network
      .then(async (response) => {
        if (response.ok && response.type === "basic") await (await caches.open(name)).put(request, response.clone());
      })
      .catch(() => {}),
  );
  const saved = await caches.match(request, { cacheName: name });
  return saved ?? network;
}

/* Files ------------------------------------------------------------------ */

/**
 * For a file request, where it is saved (`key`) and fetched from (`source`),
 * or null if it is not one. An R2 file is saved under its /stored/ link,
 * which this worker can fetch without knowing the files domain (the site's
 * route redirects there); asked for by either link, it is the same copy.
 * An UploadThing file is saved under its own URL.
 */
function fileUrl(url) {
  if (url.origin === self.location.origin) {
    const stored = SAME_ORIGIN_STORED.exec(url.pathname);
    if (stored) return { key: url.origin + url.pathname, source: url.origin + url.pathname, stored: true };
    const match = SAME_ORIGIN_FILE.exec(url.pathname);
    if (!match) return null;
    const file = `https://${match[1]}.ufs.sh/f/${match[2]}`;
    return { key: file, source: file, stored: false };
  }
  const onR2 = R2_FILE.exec(url.origin + url.pathname);
  if (onR2) return { key: `${self.location.origin}/stored/${onR2[1]}`, source: url.origin + url.pathname, stored: true };
  return UFS_FILE.test(url.origin + url.pathname) ? { key: url.origin + url.pathname, source: url.origin + url.pathname, stored: false } : null;
}

async function handleFile(event, file) {
  const { request } = event;
  const navigation = request.mode === "navigate";
  const cache = await caches.open(FILES);
  const saved = await cache.match(file.key);
  if (saved) return saved;

  let response;
  try {
    // A /files/ link first asks this site's route, which only sends links to
    // this site's own UploadThing app on (a redirect; anything else, a 404).
    // A /stored/ link is fetched through its route, redirect and all.
    if (!file.stored && new URL(request.url).origin === self.location.origin) {
      const check = await fetch(request.url, { redirect: "manual", credentials: "omit" });
      if (check.type !== "opaqueredirect") return check;
    }
    // Always CORS (the storage host allows any origin), even for an <img>:
    // a no-cors copy would be opaque, its size unknown and padded in the quota.
    response = await fetch(file.source, { mode: "cors", credentials: "omit" });
  } catch {
    if (!navigation) return Response.error();
    // A /stored/ page: the browser follows the route's redirect itself, and
    // shows the files domain's own answer (or, offline, the offline page).
    if (file.stored) return fetch(request).catch(offlinePage);
    // The storage host answers errors (a missing file) without CORS headers,
    // which fails like no network does. If it can be reached, let it show its
    // own answer; if not, the offline page.
    const reachable = await fetch(file.source, { mode: "no-cors", credentials: "omit" }).then(
      () => true,
      () => false,
    );
    if (reachable) return Response.redirect(file.source, 302);
    return offlinePage();
  }

  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
  if (response.status !== 200 || !FILE_TYPES.has(type) || !response.body) {
    // Not a paper's file (an error, or another type): never shown as a page
    // of this site. The storage host shows it on its own.
    if (!navigation) return response;
    return file.stored ? fetch(request).catch(offlinePage) : Response.redirect(file.source, 302);
  }

  // Stream to the page while a copy goes into the cache. New responses, not
  // the storage host's: served for /files/… one must not carry another
  // origin's URL. Only PDFs and images get here, so nothing runs as this site.
  const headers = fileHeaders(response.headers, type);
  const [toPage, toCache] = response.body.tee();
  event.waitUntil(saveFile(cache, file.key, new Response(toCache, { status: 200, headers })));
  return new Response(toPage, { status: 200, headers });
}

async function offlinePage() {
  return (await caches.match(OFFLINE_URL, { cacheName: PAGES })) ?? Response.error();
}

function fileHeaders(source, type) {
  const headers = new Headers({ "content-type": type });
  // Not content-length: the body here is already decoded, so a compressed
  // length would cut it short. saveFile sets the real one.
  for (const name of ["content-disposition", "etag", "last-modified"]) {
    const value = source.get(name);
    if (value) headers.set(name, value);
  }
  // Served from this origin now: never let a browser guess the type.
  headers.set("x-content-type-options", "nosniff");
  return headers;
}

async function saveFile(cache, key, response) {
  const blob = await response.blob();
  if (blob.size > MAX_ONE_FILE_BYTES) return;
  const headers = new Headers(response.headers);
  headers.set("content-length", String(blob.size));
  headers.set("x-hh-bytes", String(blob.size));
  headers.set("x-hh-saved-at", String(Date.now()));
  await cache.put(key, new Response(blob, { status: 200, headers }));
  await trim(FILES, MAX_FILES, MAX_FILE_BYTES);
}

/* Limits ----------------------------------------------------------------- */

/**
 * Drops the oldest entries (the cache keeps insertion order, and a page saved
 * again moves to the end) until at most `maxEntries` remain and their
 * x-hh-bytes add up to at most `maxBytes`. `keep` entries are never dropped.
 */
async function trim(name, maxEntries, maxBytes, keep = () => false) {
  const cache = await caches.open(name);
  const keys = (await cache.keys()).filter((request) => !keep(request));
  let count = keys.length;
  let bytes = 0;
  const sizes = [];
  if (Number.isFinite(maxBytes)) {
    for (const request of keys) {
      const response = await cache.match(request);
      const size = Number(response?.headers.get("x-hh-bytes")) || 0;
      sizes.push(size);
      bytes += size;
    }
  }
  for (let i = 0; i < keys.length && (count > maxEntries || bytes > maxBytes); i++) {
    await cache.delete(keys[i]);
    count -= 1;
    bytes -= sizes[i] ?? 0;
  }
}
