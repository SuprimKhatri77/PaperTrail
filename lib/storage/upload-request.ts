import "server-only";

import { z } from "zod";

import { getAdminSession } from "@/lib/auth/session";
import { consumeSubmissionUpload, tooManyMessage } from "@/lib/submissions/rate-limit";
import { StorageNotConfigured } from "./r2";
import { UploadRefused, type UploadRoute } from "./uploads";

/*
 * What the two upload routes (/api/uploads and /api/uploads/complete) share:
 * reading the JSON, checking who may upload, and turning refusals into
 * answers the uploader shows as they are.
 */

const routeField = z.object({ for: z.enum(["resource", "submission"]) });

/** The JSON body, or a refusal. Only JSON, so another site's form can't post here. */
export async function readUploadRequest(request: Request): Promise<{ route: UploadRoute; body: unknown } | Response> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Send JSON." }, { status: 415 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > 64 * 1024) {
    return Response.json({ error: "Too many files at once." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = routeField.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Say what the files are for." }, { status: 400 });
  return { route: parsed.data.for, body };
}

/**
 * Who is uploading: an admin's user id for a paper or note, nobody for a
 * student's submission (checked against the honeypot and the per-visitor
 * limit when `countSubmission` is set, i.e. once per upload, when signing).
 */
export async function uploader(
  request: Request,
  route: UploadRoute,
  { countSubmission, website }: { countSubmission: boolean; website?: unknown },
): Promise<{ userId: string | null } | Response> {
  if (route === "resource") {
    const session = await getAdminSession();
    if (!session) return Response.json({ error: "Sign in as an admin to upload files." }, { status: 401 });
    return { userId: session.user.id };
  }
  // The form's hidden field, filled in only by bots.
  if (website) return Response.json({ error: "The upload did not finish." }, { status: 400 });
  if (countSubmission) {
    const limit = await consumeSubmissionUpload(request.headers);
    if (!limit.allowed) return Response.json({ error: tooManyMessage(limit.retryAfter) }, { status: 429 });
  }
  return { userId: null };
}

/** A refusal or storage failure as an answer; anything else is a bug and is thrown. */
export function uploadFailed(error: unknown): Response {
  if (error instanceof UploadRefused) return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof StorageNotConfigured) {
    console.error("[storage]", error.message);
    return Response.json({ error: "Uploads are not set up on this server." }, { status: 503 });
  }
  console.error("[storage] Upload request failed", error);
  return Response.json({ error: "The upload did not finish. Try again." }, { status: 502 });
}
