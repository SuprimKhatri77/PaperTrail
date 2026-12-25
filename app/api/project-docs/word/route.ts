import { z } from "zod";

import { codeFields, readCodeRequest, refused, stagingStamp } from "@/lib/codes/request";
import { applyCode } from "@/lib/codes/rules";
import { buildWordFile } from "@/lib/codes/word";
import { projectDocSchema } from "@/lib/project-docs/model";

const bodySchema = z.object({
  ...codeFields,
  doc: projectDocSchema,
  /** Each picture's id, type and size; the bytes stay in the browser (lib/codes/word.ts). */
  images: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        type: z.enum(["png", "jpg"]),
        width: z.number().int().min(1).max(20_000),
        height: z.number().int().min(1).max(20_000),
      }),
    )
    .max(500),
});

/**
 * POST /api/project-docs/word { code, deviceId, doc, images }: the Word file, once the code allows the download
 * (lib/codes/rules.ts). Answers { file (base64), media (zip entry -> picture id), downloadsLeft }.
 */
export async function POST(request: Request) {
  const body = await readCodeRequest(request);
  if (body instanceof Response) return body;
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "That draft couldn't be read." }, { status: 400 });
  const { code, deviceId, doc, images } = parsed.data;

  // A wrong code is turned away before any work; the file is built before the download is counted, so a file
  // that can't be built never uses one up.
  const check = await applyCode({ code, deviceId, doc, use: "check" });
  if (!check.ok) return refused(request, check.reason);
  const { file, media } = await buildWordFile(doc, images, stagingStamp());
  const result = await applyCode({ code, deviceId, doc, use: "download" });
  if (!result.ok) return refused(request, result.reason);

  return Response.json(
    { file: Buffer.from(file).toString("base64"), media, downloadsLeft: result.downloadsLeft },
    { headers: { "Cache-Control": "no-store" } },
  );
}
