import type { NextRequest } from "next/server";

import { visitorKey } from "@/lib/catalog/counters";
import { searchCatalog } from "@/lib/catalog/search";
import { toSearchHits } from "@/lib/catalog/search-results";
import { redisRateLimitStorage } from "@/lib/auth/rate-limit";

/** Search for the command palette: GET /api/search?q=… */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";

  // Uncached queries scan the catalog, so cap them per visitor.
  const ip =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local";
  const limit = await redisRateLimitStorage.consume(`search:${visitorKey(ip)}`, { window: 60, max: 60 });
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many searches. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  }

  const hits = toSearchHits(await searchCatalog(q));
  return Response.json(hits, { headers: { "Cache-Control": "no-store" } });
}
