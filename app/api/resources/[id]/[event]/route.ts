import { after, type NextRequest } from "next/server";

import {
  type CounterEvent,
  flushCountersIfDue,
  isResourceId,
  recordHit,
  visitorKey,
} from "@/lib/catalog/counters";

const events = new Set<CounterEvent>(["view", "download"]);

/**
 * Counts a view or download of a published resource. Sent by the viewer with
 * navigator.sendBeacon, so the response body is never read.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/resources/[id]/[event]">) {
  const { id, event } = await ctx.params;
  if (!isResourceId(id) || !events.has(event as CounterEvent)) {
    return new Response(null, { status: 404 });
  }

  // Beacons from other sites would inflate counts; same-origin only.
  const origin = request.headers.get("origin");
  if (origin && originHost(origin) !== request.headers.get("host")) {
    return new Response(null, { status: 403 });
  }

  // Vercel sets x-real-ip / x-forwarded-for itself; locally both are absent.
  const ip =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local";

  after(async () => {
    await recordHit(event as CounterEvent, id, visitorKey(ip));
    await flushCountersIfDue();
  });

  return new Response(null, { status: 204 });
}

/** Host of an Origin header; null for "null" or anything unparsable. */
function originHost(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}
