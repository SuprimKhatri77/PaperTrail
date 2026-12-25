import { describe, expect, test } from "bun:test";

import { screenshotBucket } from "./og-bucket";

const endpoint = "https://account.r2.cloudflarestorage.com/bucket";

/** A fake R2 that records each request and answers with `reply`. */
function fakeR2(reply: (url: URL, init: RequestInit) => Response = () => new Response(null, { status: 200 })) {
  const calls: { method: string; url: URL }[] = [];
  return {
    calls,
    client: {
      fetch: async (url: string, init: RequestInit) => {
        calls.push({ method: init.method ?? "GET", url: new URL(url) });
        return reply(new URL(url), init);
      },
    },
  };
}

const listing = (keys: string[], next?: string) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult>${keys.map((key) => `<Contents><Key>${key}</Key></Contents>`).join("")}<IsTruncated>${next ? "true" : "false"}</IsTruncated>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ""}</ListBucketResult>`,
  );

describe("the screenshot bucket", () => {
  test("puts a PNG under its og/ key, with its type and an hour's cache", async () => {
    const r2 = fakeR2();
    let headers: Headers | undefined;
    const bucket = screenshotBucket(
      {
        fetch: async (url, init) => {
          headers = new Headers(init.headers);
          return r2.client.fetch(url, init);
        },
      },
      endpoint,
    );
    await bucket.put("og/u/pu/bca.png", new Uint8Array([1, 2, 3]));
    expect(r2.calls).toEqual([{ method: "PUT", url: new URL(`${endpoint}/og/u/pu/bca.png`) }]);
    expect(headers?.get("content-type")).toBe("image/png");
    expect(headers?.get("cache-control")).toBe("public, max-age=3600");
  });

  test("refuses to put or delete outside og/, before sending anything", async () => {
    const r2 = fakeR2();
    const bucket = screenshotBucket(r2.client, endpoint);
    for (const key of ["pu/bca/semester-1/maths/2023-fall-ab12cd.pdf", "uploads/x.pdf", "og/../pu/x.pdf", "og"]) {
      await expect(bucket.put(key, new Uint8Array([1]))).rejects.toThrow(/Refusing to touch/);
      await expect(bucket.delete(key)).rejects.toThrow(/Refusing to touch/);
    }
    expect(r2.calls).toHaveLength(0);
  });

  test("a delete of a key already gone counts as done; another error throws", async () => {
    await screenshotBucket(fakeR2(() => new Response(null, { status: 404 })).client, endpoint).delete("og/a.png");
    await expect(
      screenshotBucket(
        fakeR2(() => new Response("<Code>AccessDenied</Code>", { status: 403 })).client,
        endpoint,
      ).delete("og/a.png"),
    ).rejects.toThrow(/HTTP 403 AccessDenied/);
  });

  test("lists only the og/ prefix, page by page", async () => {
    const r2 = fakeR2((url) =>
      url.searchParams.get("continuation-token") ? listing(["og/u/pu.png"]) : listing(["og/index.png"], "next&amp;1"),
    );
    expect(await screenshotBucket(r2.client, endpoint).list()).toEqual(["og/index.png", "og/u/pu.png"]);
    expect(r2.calls.map(({ url }) => url.searchParams.get("prefix"))).toEqual(["og/", "og/"]);
    expect(r2.calls[1].url.searchParams.get("continuation-token")).toBe("next&1");
  });

  test("throws if a listing ever holds a key outside og/", async () => {
    const r2 = fakeR2(() => listing(["og/index.png", "pu/bca/x.pdf"]));
    await expect(screenshotBucket(r2.client, endpoint).list()).rejects.toThrow(/Refusing to touch "pu\/bca\/x.pdf"/);
  });
});
