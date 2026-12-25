import { z } from "zod";

import { readUploadRequest, uploader, uploadFailed } from "@/lib/storage/upload-request";
import { signInput, signUploads } from "@/lib/storage/uploads";

/**
 * POST /api/uploads { for: "resource" | "submission", files: [{ type, size }], website? }:
 * a key and a signed PUT URL for each file, to upload it straight to storage.
 * Then POST /api/uploads/complete. See lib/storage/uploads.ts.
 */
export async function POST(request: Request) {
  const read = await readUploadRequest(request);
  if (read instanceof Response) return read;
  const parsed = signInput.extend({ website: z.string().max(500).optional() }).safeParse(read.body);
  if (!parsed.success) return Response.json({ error: "Send the files' types and sizes." }, { status: 400 });
  const who = await uploader(request, read.route, { countSubmission: true, website: parsed.data.website });
  if (who instanceof Response) return who;
  try {
    return Response.json({ files: await signUploads(read.route, parsed.data.files) });
  } catch (error) {
    return uploadFailed(error);
  }
}
