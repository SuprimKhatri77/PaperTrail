import { isCronAuthorized } from "@/lib/cron";
import { env } from "@/lib/env";
import { cleanUpAbandonedUploads } from "@/lib/storage/cleanup";

/**
 * Daily (vercel.json "crons"): removes uploads an admin never saved into a
 * paper or note, and ones a student never sent in, from storage and from
 * pending_uploads and submission_uploads.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return new Response(null, { status: 401 });
  }
  const result = await cleanUpAbandonedUploads();
  console.log("[cron] clean-uploads", result);
  return Response.json(result, { status: result.failed ? 502 : 200 });
}
