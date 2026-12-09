import type { NextRequest } from "next/server";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { findPlaceOptions } from "@/lib/catalog/queries";
import { pageParam } from "@/lib/list-params";

/**
 * Places for the /papers "Where" filter, 20 at a time:
 *   GET /api/catalog/places?q=pu&page=2
 * Returns { options: [{ value, label, detail }], nextPage: number | null }.
 * Answers come from the Redis-backed catalog cache; requests are capped per
 * visitor like the sidebar's subjects.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const page = pageParam({ page: params.get("page") ?? undefined });

  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limit = await redisRateLimitStorage.consume(`places:${visitorKey(ip)}`, { window: 60, max: 240 });
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  }

  return Response.json(await findPlaceOptions({ q, page }), {
    // Public catalog data: browsers may reuse it briefly.
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
