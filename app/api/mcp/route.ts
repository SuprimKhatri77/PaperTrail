import { redisRateLimitStorage } from "@/lib/auth/rate-limit";
import { visitorKey } from "@/lib/catalog/counters";
import { env } from "@/lib/env";
import { adminInstructions, adminTools } from "@/lib/mcp/admin-tools";
import { bearerMatches, handleBody, type Server } from "@/lib/mcp/protocol";
import { reportError } from "@/lib/report-error";

/*
 * The admin's MCP server: the admin's agent (Claude) reads papers and saves
 * draft questions through it (lib/mcp/admin-tools.ts). Signed in with
 * `Authorization: Bearer <ADMIN_MCP_TOKEN>`; without the variable the route
 * doesn't exist. Stateless Streamable HTTP: each POST gets its JSON answer.
 */

const server: Server = {
  name: "hernehoraa-admin",
  version: "1.0.0",
  instructions: adminInstructions,
  tools: adminTools,
  onError(error, tool) {
    console.error(`[mcp] ${tool}`, error);
    reportError(error);
  },
};

/** Calls per minute from one address; a wrong token counts too, so guessing is slow. */
const mcpLimit = { window: 60, max: 120 };

export async function POST(request: Request) {
  if (!env.ADMIN_MCP_TOKEN) return new Response(null, { status: 404 });

  // Vercel sets x-real-ip / x-forwarded-for itself; locally both are absent.
  const headers = request.headers;
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limit = await redisRateLimitStorage.consume(`mcp:${visitorKey(ip)}`, mcpLimit);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  if (!(await bearerMatches(headers.get("authorization"), env.ADMIN_MCP_TOKEN))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const answer = await handleBody(server, await request.text());
  if (answer === null) return new Response(null, { status: 202 });
  return Response.json(answer);
}

/** No server-sent event stream and no sessions: only POST. */
function notAllowed() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export { notAllowed as GET, notAllowed as DELETE };
