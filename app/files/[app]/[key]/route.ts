import { env } from "@/lib/env";
import { fileAppPattern, fileKeyPattern, storedFileUrl, uploadThingAppId } from "@/lib/storage/file-href";

/**
 * A paper or note's file, by this site's link (see lib/storage/file-href.ts).
 * The service worker answers these itself; this route is for browsers without
 * it (the first visit, or no support): it sends them on to the storage host.
 * Only this site's UploadThing app, so the link can't point at someone else's
 * files (any app is allowed when the token isn't a real one, as in e2e).
 */
export async function GET(_request: Request, ctx: RouteContext<"/files/[app]/[key]">) {
  const { app, key } = await ctx.params;
  const ownApp = uploadThingAppId(env.UPLOADTHING_TOKEN);
  if (!fileAppPattern.test(app) || !fileKeyPattern.test(key) || (ownApp && app !== ownApp)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(null, {
    status: 307,
    headers: {
      location: storedFileUrl(app, key),
      // A key always names the same file; a day lets the CDN answer repeats.
      "cache-control": "public, max-age=86400",
    },
  });
}
