import { z } from "zod";

import { readUploadRequest, uploader, uploadFailed } from "@/lib/storage/upload-request";
import { signInput, signUploads } from "@/lib/storage/uploads";
import { visitorIp } from "@/lib/submissions/rate-limit";
import { passesTurnstile, turnstileFailedMessage } from "@/lib/turnstile";

/**
 * POST /api/uploads { for: "resource" | "submission", files: [{ type, size }], website?, turnstile? }:
 * a key and a signed PUT URL for each file, to upload it straight to storage.
 * Then POST /api/uploads/complete. See lib/storage/uploads.ts. A student's
 * upload needs a Turnstile token when Turnstile is set up (lib/turnstile.ts).
 */
export async function POST(request: Request) {
  const read = await readUploadRequest(request);
  if (read instanceof Response) return read;
  const parsed = signInput
    .extend({ website: z.string().max(500).optional(), turnstile: z.string().max(4096).optional() })
    .safeParse(read.body);
  if (!parsed.success) return Response.json({ error: "Send the files' types and sizes." }, { status: 400 });
  const who = await uploader(request, read.route, { countSubmission: true, website: parsed.data.website });
  if (who instanceof Response) return who;
  if (read.route === "submission" && !(await passesTurnstile(parsed.data.turnstile, visitorIp(request.headers)))) {
    return Response.json({ error: turnstileFailedMessage }, { status: 403 });
  }
  try {
    return Response.json({ files: await signUploads(read.route, parsed.data.files, { headers: request.headers }) });
  } catch (error) {
    return uploadFailed(error);
  }
}
