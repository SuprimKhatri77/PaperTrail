import "server-only";

import { AwsClient, AwsV4Signer } from "aws4fetch";

import { env } from "@/lib/env";

/**
 * Cloudflare R2, through its S3 API, signed by aws4fetch. Files are read from
 * the bucket's public domain (FILES_URL); this module only writes, checks and
 * deletes them. Keys are paths ("pu/bca/…/2024-fall-ab12cd.pdf"), so each
 * segment is encoded on its own.
 */

export class StorageNotConfigured extends Error {
  constructor() {
    super("File storage is not set up: set the R2_ variables and FILES_URL.");
  }
}

class StorageRequestFailed extends Error {}

type Bucket = { client: AwsClient; endpoint: string; accessKeyId: string; secretAccessKey: string; publicUrl: string };

let bucket: Bucket | undefined;

function r2(): Bucket {
  if (bucket) return bucket;
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, FILES_URL } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !FILES_URL) {
    throw new StorageNotConfigured();
  }
  bucket = {
    client: new AwsClient({
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
      retries: 2,
    }),
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    publicUrl: FILES_URL,
  };
  return bucket;
}

/** Whether R2 is configured (uploads go there; without it they can't start). */
export function storageReady() {
  return Boolean(
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET && env.FILES_URL,
  );
}

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

/**
 * Whether a file's row points into this bucket: its link is this bucket's
 * public URL for its key. Anything else (UploadThing, from before the move,
 * even with a "/" in its key like the seeded files) is read from its link.
 */
export function inThisBucket(key: string, url: string) {
  return Boolean(env.FILES_URL) && url === `${env.FILES_URL}/${encodeKey(key)}`;
}

/** The public URL a stored file is read from. */
export function publicFileUrl(key: string) {
  const base = env.FILES_URL;
  if (!base) throw new StorageNotConfigured();
  return `${base}/${encodeKey(key)}`;
}

async function send(method: string, key: string, init: { headers?: HeadersInit; body?: BodyInit } = {}) {
  const { client, endpoint } = r2();
  return client.fetch(`${endpoint}/${encodeKey(key)}`, { method, ...init });
}

async function expectOk(response: Response, what: string) {
  if (response.ok) return response;
  // R2's error body is a short XML document naming the S3 error code.
  const code = /<Code>([^<]+)<\/Code>/.exec(await response.text().catch(() => ""))?.[1];
  throw new StorageRequestFailed(`${what} failed: HTTP ${response.status}${code ? ` ${code}` : ""}`);
}

/**
 * A URL the browser can PUT one file to, for a few minutes. Its type and
 * exact size are part of the signature, so R2 refuses any other.
 */
export async function signedUploadUrl(
  key: string,
  file: { contentType: string; size: number },
  expiresInSeconds = 600,
) {
  const { endpoint, accessKeyId, secretAccessKey } = r2();
  const url = new URL(`${endpoint}/${encodeKey(key)}`);
  url.searchParams.set("X-Amz-Expires", String(expiresInSeconds));
  const signer = new AwsV4Signer({
    method: "PUT",
    url: url.toString(),
    headers: { "content-type": file.contentType, "content-length": String(file.size) },
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
    signQuery: true,
    // aws4fetch leaves content-type and content-length out of a signature by default.
    allHeaders: true,
  });
  const signed = await signer.sign();
  return signed.url.toString();
}

/**
 * A URL that reads one file for a few minutes, straight from the bucket's S3 endpoint rather than its public domain.
 * For files not public yet (a student's, waiting for an admin): the files domain refuses uploads/ and submissions/.
 */
export async function signedFileUrl(key: string, expiresInSeconds = 600) {
  const { endpoint, accessKeyId, secretAccessKey } = r2();
  const url = new URL(`${endpoint}/${encodeKey(key)}`);
  url.searchParams.set("X-Amz-Expires", String(expiresInSeconds));
  const signer = new AwsV4Signer({
    method: "GET",
    url: url.toString(),
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
    signQuery: true,
  });
  return (await signer.sign()).url.toString();
}

/** A stored file's size and type, or null if there is none under that key. */
export async function statFile(key: string): Promise<{ size: number; contentType: string } | null> {
  const response = await send("HEAD", key);
  if (response.status === 404) return null;
  await expectOk(response, "Checking a file");
  return {
    size: Number(response.headers.get("content-length") ?? 0),
    contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim(),
  };
}

/** The first bytes of a stored file, to check what it really is. */
export async function readFileStart(key: string, bytes = 16): Promise<Uint8Array> {
  const response = await expectOk(
    await send("GET", key, { headers: { range: `bytes=0-${bytes - 1}` } }),
    "Reading a file",
  );
  return new Uint8Array(await response.arrayBuffer()).slice(0, bytes);
}

/** Headers a filed copy is stored with: its type, a readable name when saved, and a long cache. */
function fileHeaders(contentType: string, downloadName?: string): Record<string, string> {
  return {
    "content-type": contentType,
    // A key always names the same bytes (filing writes new keys, never over old ones).
    "cache-control": "public, max-age=31536000, immutable",
    ...(downloadName ? { "content-disposition": `inline; filename="${downloadName.replace(/["\\\r\n]/g, "")}"` } : {}),
  };
}

/** Stores bytes under a key, replacing anything there. */
export async function putFile(
  key: string,
  body: Blob | ArrayBuffer | Uint8Array,
  { contentType, downloadName }: { contentType: string; downloadName?: string },
) {
  const data = body instanceof Blob ? await body.arrayBuffer() : body;
  await expectOk(
    await send("PUT", key, { headers: fileHeaders(contentType, downloadName), body: data as BodyInit }),
    "Storing a file",
  );
}

/** Copies a stored file inside the bucket to a new key, with new headers. */
export async function copyFile(
  from: string,
  to: string,
  { contentType, downloadName }: { contentType: string; downloadName?: string },
) {
  const { endpoint } = r2();
  const bucketName = new URL(endpoint).pathname.slice(1);
  await expectOk(
    await send("PUT", to, {
      headers: {
        ...fileHeaders(contentType, downloadName),
        "x-amz-copy-source": `/${bucketName}/${encodeKey(from)}`,
        "x-amz-metadata-directive": "REPLACE",
      },
    }),
    "Copying a file",
  );
}

/**
 * Deletes stored files, a few at a time. A key with nothing under it counts
 * as deleted. Resolves to whether every delete went through.
 */
export async function deleteR2Files(keys: string[]): Promise<boolean> {
  let ok = true;
  const queue = [...keys];
  await Promise.all(
    Array.from({ length: Math.min(6, queue.length) }, async () => {
      for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
        const response = await send("DELETE", key).catch(() => null);
        if (!response || !(response.ok || response.status === 404)) ok = false;
      }
    }),
  );
  return ok;
}
