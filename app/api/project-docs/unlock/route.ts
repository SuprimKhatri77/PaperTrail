import { z } from "zod";

import { codeFields, readCodeRequest, refused, stagingStamp } from "@/lib/codes/request";
import { applyCode } from "@/lib/codes/rules";
import { projectDocSchema } from "@/lib/project-docs/model";

/**
 * POST /api/project-docs/unlock { code, deviceId, doc }: a PDF (print) download. Checked and counted like a Word
 * download, then the page prints without its preview watermark.
 *
 * Workaround, labelled: the PDF is printed by the browser, so this lock is only as strong as the page's own code.
 * Each page carries its own watermark element that the preview puts back if it is removed (stampPages in
 * paged-preview.tsx), so a stylesheet can't hide it, but a script still could. Server-made PDFs are the follow-up
 * (card f6c9d02e). On staging the watermark always stays (`watermark: true`).
 */
export async function POST(request: Request) {
  const body = await readCodeRequest(request);
  if (body instanceof Response) return body;
  const parsed = z.object({ ...codeFields, doc: projectDocSchema }).safeParse(body);
  if (!parsed.success) return Response.json({ error: "That draft couldn't be read." }, { status: 400 });
  const { code, deviceId, doc } = parsed.data;
  const result = await applyCode({ code, deviceId, doc, use: "download" });
  if (!result.ok) return refused(request, result.reason);
  return Response.json(
    { downloadsLeft: result.downloadsLeft, watermark: Boolean(stagingStamp()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
