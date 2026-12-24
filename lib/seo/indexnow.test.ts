import { describe, expect, test } from "bun:test";

import {
  changedUrls,
  INDEXNOW_KEY,
  notifyIndexNow,
  snapshotOf,
  submitUrls,
  type SnapshotStore,
  type UrlSnapshot,
} from "./indexnow";

const siteUrl = "https://www.example.com";
const page = (path: string) => `${siteUrl}${path}`;

/** A fetch that records its calls and answers with the given status. */
function fakeFetch(status = 202) {
  const calls: { url: string; init: RequestInit; body: { urlList: string[]; [key: string]: unknown } }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    return new Response(status === 200 || status === 202 ? "" : "bad request body", { status });
  }) as unknown as typeof fetch;
  return { fetch: fetchFn, calls };
}

function fakeStore(initial: UrlSnapshot = {}) {
  const data = { ...initial };
  let writes = 0;
  const store: SnapshotStore = {
    async read() {
      return { ...data };
    },
    async write({ set, remove }) {
      writes++;
      Object.assign(data, set);
      for (const url of remove) delete data[url];
    },
  };
  return { store, data, writes: () => writes };
}

describe("snapshotOf", () => {
  test("keeps Date, string and missing lastModified", () => {
    const snapshot = snapshotOf([
      { url: page("/a"), lastModified: new Date("2026-01-02T03:04:05.000Z") },
      { url: page("/b"), lastModified: "2026-02-01" },
      { url: page("/c") },
    ]);
    expect(snapshot).toEqual({
      [page("/a")]: "2026-01-02T03:04:05.000Z",
      [page("/b")]: "2026-02-01",
      [page("/c")]: "",
    });
  });
});

describe("changedUrls", () => {
  test("finds new, changed and removed URLs, and skips unchanged ones", () => {
    const previous = { [page("/same")]: "1", [page("/edited")]: "1", [page("/gone")]: "1" };
    const current = { [page("/same")]: "1", [page("/edited")]: "2", [page("/new")]: "" };
    expect(changedUrls(previous, current)).toEqual({
      changed: [page("/edited"), page("/new")],
      removed: [page("/gone")],
    });
  });
});

describe("submitUrls", () => {
  test("posts the IndexNow body and header", async () => {
    const { fetch, calls } = fakeFetch(200);
    await submitUrls([page("/a")], { siteUrl, fetch });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.indexnow.org/indexnow");
    expect(calls[0].init.method).toBe("POST");
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("application/json; charset=utf-8");
    expect(calls[0].body).toEqual({
      host: "www.example.com",
      key: INDEXNOW_KEY,
      keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`,
      urlList: [page("/a")],
    });
  });

  test("splits more than 10,000 URLs into several requests", async () => {
    const { fetch, calls } = fakeFetch();
    const urls = Array.from({ length: 10_001 }, (_, i) => page(`/p/${i}`));
    await submitUrls(urls, { siteUrl, fetch });
    expect(calls.map((call) => call.body.urlList.length)).toEqual([10_000, 1]);
  });

  test("drops URLs on other hosts", async () => {
    const { fetch, calls } = fakeFetch();
    await submitUrls([page("/a"), "https://evil.example.org/x", "not a url"], { siteUrl, fetch });
    expect(calls[0].body.urlList).toEqual([page("/a")]);
  });

  test("accepts 202 and throws on 422 with the status and body", async () => {
    await submitUrls([page("/a")], { siteUrl, fetch: fakeFetch(202).fetch });
    await expect(submitUrls([page("/a")], { siteUrl, fetch: fakeFetch(422).fetch })).rejects.toThrow(
      /422.*bad request body/,
    );
  });

  test("sends nothing for an empty list", async () => {
    const { fetch, calls } = fakeFetch();
    await submitUrls([], { siteUrl, fetch });
    expect(calls).toHaveLength(0);
  });
});

describe("notifyIndexNow", () => {
  const entry = (path: string, lastModified?: string) => ({ url: page(path), lastModified });

  test("first run sends everything, a repeat run sends nothing", async () => {
    const { fetch, calls } = fakeFetch();
    const { store, data, writes } = fakeStore();
    const sitemap = async () => [entry("/a", "1"), entry("/b")];

    expect(await notifyIndexNow({ sitemap, store, siteUrl, fetch })).toEqual({ submitted: 2, removed: 0 });
    expect(calls).toHaveLength(1);
    expect(data).toEqual({ [page("/a")]: "1", [page("/b")]: "" });

    expect(await notifyIndexNow({ sitemap, store, siteUrl, fetch })).toEqual({ submitted: 0, removed: 0 });
    expect(calls).toHaveLength(1);
    expect(writes()).toBe(1);
  });

  test("sends a change and a removal in one call and updates the store", async () => {
    const { fetch, calls } = fakeFetch();
    const { store, data } = fakeStore({ [page("/a")]: "1", [page("/b")]: "1" });
    const result = await notifyIndexNow({ sitemap: async () => [entry("/a", "2")], store, siteUrl, fetch });

    expect(result).toEqual({ submitted: 1, removed: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0].body.urlList).toEqual([page("/a"), page("/b")]);
    expect(data).toEqual({ [page("/a")]: "2" });
  });

  test("a failed submission throws and leaves the store alone", async () => {
    const { store, data, writes } = fakeStore({ [page("/a")]: "1" });
    await expect(
      notifyIndexNow({ sitemap: async () => [entry("/a", "2")], store, siteUrl, fetch: fakeFetch(500).fetch }),
    ).rejects.toThrow(/500/);
    expect(data).toEqual({ [page("/a")]: "1" });
    expect(writes()).toBe(0);
  });
});
