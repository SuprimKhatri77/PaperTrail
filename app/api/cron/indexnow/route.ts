import { isCronAuthorized } from "@/lib/cron";
import { env } from "@/lib/env";
import { reportError } from "@/lib/report-error";
import { runIndexNow } from "@/lib/seo/indexnow-server";

/**
 * Daily (vercel.json "crons"): a backstop for the admin-write hook. Sends
 * the first submission after a deploy and retries any that failed.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return new Response(null, { status: 401 });
  }
  try {
    const result = await runIndexNow();
    console.log("[cron] indexnow", result);
    return Response.json(result);
  } catch (error) {
    console.error("[cron] indexnow", error);
    reportError(error);
    return Response.json({ error: "IndexNow submission failed" }, { status: 502 });
  }
}
