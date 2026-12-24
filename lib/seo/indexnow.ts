import type { MetadataRoute } from "next";

/** Public by design: IndexNow checks it against the copy served at keyLocation. */
export const INDEXNOW_KEY = "9b943fdd2132bc1137a5be832bf9fb1a";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/** IndexNow accepts at most 10,000 URLs per request. */
const MAX_URLS_PER_REQUEST = 10_000;

/** Absolute URL -> lastModified as an ISO string, or "" when the entry has none. */
export type UrlSnapshot = Record<string, string>;

export function snapshotOf(sitemap: MetadataRoute.Sitemap): UrlSnapshot {
  const snapshot: UrlSnapshot = {};
  for (const entry of sitemap) {
    const modified = entry.lastModified;
    snapshot[entry.url] = modified instanceof Date ? modified.toISOString() : (modified ?? "");
  }
  return snapshot;
}

/** What to tell IndexNow: URLs that are new or modified, and URLs that are gone. Sorted. */
export function changedUrls(previous: UrlSnapshot, current: UrlSnapshot) {
  const changed = Object.keys(current).filter((url) => !(url in previous) || previous[url] !== current[url]);
  const removed = Object.keys(previous).filter((url) => !(url in current));
  return { changed: changed.sort(), removed: removed.sort() };
}

type SubmitOptions = { siteUrl: string; fetch?: typeof fetch; endpoint?: string };

export async function submitUrls(urls: string[], options: SubmitOptions): Promise<void> {
  const { host, origin } = new URL(options.siteUrl);
  // IndexNow rejects URLs on other hosts, which would fail the whole request.
  const own = urls.filter((url) => URL.canParse(url) && new URL(url).host === host);
  if (own.length === 0) return;

  const send = options.fetch ?? fetch;
  for (let start = 0; start < own.length; start += MAX_URLS_PER_REQUEST) {
    const response = await send(options.endpoint ?? INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key: INDEXNOW_KEY,
        keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
        urlList: own.slice(start, start + MAX_URLS_PER_REQUEST),
      }),
    });
    if (response.status !== 200 && response.status !== 202) {
      const body = await response.text().catch(() => "");
      throw new Error(`IndexNow responded ${response.status}: ${body.slice(0, 200)}`);
    }
  }
}

export type SnapshotStore = {
  read(): Promise<UrlSnapshot>;
  write(changes: { set: UrlSnapshot; remove: string[] }): Promise<void>;
};

/**
 * Submits the URLs that changed since the last successful run. The stored
 * snapshot moves only after IndexNow accepts them, so a failure is retried
 * on the next run. The first run (empty snapshot) submits everything.
 */
export async function notifyIndexNow(deps: {
  sitemap: () => Promise<MetadataRoute.Sitemap>;
  store: SnapshotStore;
  siteUrl: string;
  fetch?: typeof fetch;
  endpoint?: string;
}): Promise<{ submitted: number; removed: number }> {
  const previous = await deps.store.read();
  const current = snapshotOf(await deps.sitemap());
  const { changed, removed } = changedUrls(previous, current);
  if (changed.length === 0 && removed.length === 0) return { submitted: 0, removed: 0 };

  await submitUrls([...changed, ...removed], {
    siteUrl: deps.siteUrl,
    fetch: deps.fetch,
    endpoint: deps.endpoint,
  });
  await deps.store.write({
    set: Object.fromEntries(changed.map((url) => [url, current[url]])),
    remove: removed,
  });
  return { submitted: changed.length, removed: removed.length };
}
