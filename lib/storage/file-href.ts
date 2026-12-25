/*
 * Papers and notes live on R2, read from the bucket's own domain
 * (https://files.hernehoraa.com/<key>, files-<name>.hernehoraa.com off
 * production); older ones are still on UploadThing (https://<app>.ufs.sh/f/<key>)
 * until they are copied. A PDF
 * opens in an iframe or a new tab, which are navigations to that host, and a
 * service worker only sees navigations to its own origin. So those links go
 * to /files/<app>/<key> on this site instead: the worker (public/sw.js) serves
 * a saved copy from there, even offline, and without the worker the route
 * redirects to the storage host. Images and downloads keep the storage URL;
 * the worker sees those requests anyway.
 */

/** A stored file URL. Same pattern as UFS_FILE in public/sw.js. */
const storedFile = /^https:\/\/([a-z0-9-]+)\.ufs\.sh\/f\/([A-Za-z0-9_-]+)$/;
/** A file on R2, by its public domain. Same pattern as R2_FILE in public/sw.js. */
const r2File = /^https:\/\/files(?:-[a-z0-9]+)?\.hernehoraa\.com\/((?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*)$/;
/** An R2 key in a /stored/ link: path segments of lowercase letters, digits, dots, dashes and underscores. */
export const r2KeyPattern = /^(?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*$/;
/** One path segment of /files/<app>/<key>. */
export const fileAppPattern = /^[a-z0-9-]+$/;
export const fileKeyPattern = /^[A-Za-z0-9_-]+$/;

/** This site's link for a stored file; any other URL comes back unchanged. */
export function fileHref(url: string): string {
  const onR2 = r2File.exec(url);
  if (onR2) return `/stored/${onR2[1]}`;
  const match = storedFile.exec(url);
  return match ? `/files/${match[1]}/${match[2]}` : url;
}

/** The storage URL behind /files/<app>/<key>. */
export function storedFileUrl(app: string, key: string): string {
  return `https://${app}.ufs.sh/f/${key}`;
}

/**
 * The UploadThing app id inside UPLOADTHING_TOKEN (base64 JSON with apiKey,
 * appId and regions), or null if the token is missing or not one.
 */
export function uploadThingAppId(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const { appId } = JSON.parse(atob(token)) as { appId?: unknown };
    return typeof appId === "string" && fileAppPattern.test(appId) ? appId : null;
  } catch {
    return null;
  }
}
