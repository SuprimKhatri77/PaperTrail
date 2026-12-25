import { readUploadRequest, uploader, uploadFailed } from "@/lib/storage/upload-request";
import { completeInput, completeUploads } from "@/lib/storage/uploads";

/**
 * POST /api/uploads/complete { for, files: [{ key, name }] }: checks the
 * uploaded files and records them, so a paper or submission can be saved
 * from them. Answers { files: [{ key, name, size }] } in the same order.
 */
export async function POST(request: Request) {
  const read = await readUploadRequest(request);
  if (read instanceof Response) return read;
  const parsed = completeInput.safeParse(read.body);
  if (!parsed.success) return Response.json({ error: "Send the uploaded files' keys and names." }, { status: 400 });
  const who = await uploader(request, read.route, { countSubmission: false });
  if (who instanceof Response) return who;
  try {
    return Response.json({ files: await completeUploads(read.route, parsed.data.files, who.userId) });
  } catch (error) {
    return uploadFailed(error);
  }
}
