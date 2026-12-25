import { AwsClient } from "aws4fetch";

import { assertScreenshotKey, screenshotPrefix } from "./og-screenshots";

/*
 * The screenshot script's own R2 client (scripts/og-screenshots.ts). It runs in GitHub Actions without the app's env
 * or database, so it doesn't use lib/storage/r2.ts. Every call checks its key is under og/ and throws otherwise: the
 * same bucket holds the papers and notes, and this client must never list, write or delete them.
 */

type Fetcher = { fetch: (url: string, init: RequestInit) => Promise<Response> };

export type ScreenshotBucket = ReturnType<typeof screenshotBucket>;

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

const xmlEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescapeXml(text: string) {
  return text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => xmlEntities[name]);
}

async function expectOk(response: Response, what: string) {
  if (response.ok) return response;
  const code = /<Code>([^<]+)<\/Code>/.exec(await response.text().catch(() => ""))?.[1];
  throw new Error(`${what} failed: HTTP ${response.status}${code ? ` ${code}` : ""}`);
}

/** A client for the bucket at `endpoint` (https://<account>.r2.cloudflarestorage.com/<bucket>), limited to og/. */
export function screenshotBucket(client: Fetcher, endpoint: string) {
  const send = (method: string, key: string, init: RequestInit = {}) =>
    client.fetch(`${endpoint}/${encodeKey(assertScreenshotKey(key))}`, { method, ...init });

  return {
    /** Stores one screenshot, replacing the one before it. */
    async put(key: string, png: Uint8Array) {
      await expectOk(
        await send("PUT", key, {
          headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" },
          body: png as BodyInit,
        }),
        `Storing ${key}`,
      );
    },

    /** Deletes one screenshot; one already gone counts as deleted. */
    async delete(key: string) {
      const response = await send("DELETE", key);
      if (response.status !== 404) await expectOk(response, `Deleting ${key}`);
    },

    /** Every key under og/, and nothing else: the prefix is fixed, and a key outside it in the answer throws. */
    async list() {
      const keys: string[] = [];
      let token: string | undefined;
      do {
        const url = new URL(endpoint);
        url.searchParams.set("list-type", "2");
        url.searchParams.set("prefix", screenshotPrefix);
        if (token) url.searchParams.set("continuation-token", token);
        const xml = await (await expectOk(await client.fetch(url.toString(), { method: "GET" }), "Listing og/")).text();
        for (const [, key] of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(assertScreenshotKey(unescapeXml(key)));
        token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
          ? unescapeXml(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] ?? "")
          : undefined;
      } while (token);
      return keys;
    },
  };
}

/** The bucket from R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET, or null if any is missing. */
export function screenshotBucketFromEnv(env: Record<string, string | undefined>) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  const client = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
    // One attempt per request: a failed upload is reported, not retried.
    retries: 0,
  });
  return screenshotBucket(client, `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`);
}
