import type { NextRequest } from "next/server";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { listSubjectsInPlace } from "@/lib/catalog/queries";
import { isUuid } from "@/lib/list-params";

/**
 * The subjects of one sidebar branch, fetched when it opens:
 *   GET /api/catalog/subjects?program=<id>&term=3
 *   GET /api/catalog/subjects?class=<id>
 * Answers come from the Redis-backed catalog cache; requests are capped per
 * visitor like search.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const programId = params.get("program") ?? "";
  const classId = params.get("class") ?? "";
  const term = Number(params.get("term"));

  const place = isUuid(classId)
    ? { classId }
    : isUuid(programId) && Number.isInteger(term) && term >= 1 && term <= 12
      ? { programId, term }
      : null;
  if (!place) return Response.json({ error: "Pass ?program=<id>&term=<n> or ?class=<id>" }, { status: 400 });

  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limit = await redisRateLimitStorage.consume(`tree:${visitorKey(ip)}`, { window: 60, max: 240 });
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  }

  const subjects = await listSubjectsInPlace(place);
  return Response.json(
    { subjects },
    // Public catalog data: browsers may reuse it briefly.
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
