import { env } from "@/lib/env";
import { r2KeyPattern } from "@/lib/storage/file-href";

/**
 * A paper or note's file on R2, by this site's link (see
 * lib/storage/file-href.ts). The service worker answers these itself; this
 * route is for browsers without it: it sends them on to the files domain.
 */
export async function GET(_request: Request, ctx: RouteContext<"/stored/[...key]">) {
  const { key: segments } = await ctx.params;
  const key = segments.join("/");
  if (!env.FILES_URL || !r2KeyPattern.test(key)) return new Response("Not found", { status: 404 });
  return new Response(null, {
    status: 307,
    headers: {
      location: `${env.FILES_URL}/${key}`,
      // A key always names the same file; a day lets the CDN answer repeats.
      "cache-control": "public, max-age=86400",
    },
  });
}
