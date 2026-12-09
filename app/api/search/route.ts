import type { NextRequest } from "next/server";

import { searchCatalog } from "@/lib/catalog/search";
import { consumeSearch } from "@/lib/catalog/search-limit";
import { toSearchHits } from "@/lib/catalog/search-results";

/** Search for the command palette: GET /api/search?q=… */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";

  const limit = await consumeSearch(request.headers);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many searches. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  }

  const hits = toSearchHits(await searchCatalog(q));
  return Response.json(hits, { headers: { "Cache-Control": "no-store" } });
}
