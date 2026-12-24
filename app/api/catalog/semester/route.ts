import type { NextRequest } from "next/server";

import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { listSemesterSubjects } from "@/lib/catalog/queries";
import { isUuid } from "@/lib/list-params";

/**
 * The subjects of the semester (or class) a visitor picked on My semester:
 *   GET /api/catalog/semester?program=<id>&term=3
 *   GET /api/catalog/semester?class=<id>
 * The pick itself stays on the device; this is public catalog data, from the
 * Redis-backed catalog cache, capped per visitor like the sidebar's subjects.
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
  if (!place) {
    return Response.json({ error: "Pass ?program=<id>&term=<n> or ?class=<id>" }, { status: 400 });
  }

  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limit = await redisRateLimitStorage.consume(`semester:${visitorKey(ip)}`, { window: 60, max: 120 });
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } },
    );
  }

  return Response.json(
    { subjects: await listSemesterSubjects(place) },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
