import { z } from "zod";

import { codeFields, readCodeRequest, refused, stagingStamp } from "@/lib/codes/request";
import { identityOf } from "@/lib/codes/identity";
import { applyCode } from "@/lib/codes/rules";
import { printNoncePattern } from "@/lib/print-pass/message";
import { signPrintPass } from "@/lib/print-pass/server";
import { projectDocSchema } from "@/lib/project-docs/model";

/**
 * POST /api/project-docs/unlock { code, deviceId, doc, printNonce }: a PDF (print) download. Checked and counted like
 * a Word download; the answer carries a print pass (lib/print-pass) for the browser's one-time number and this
 * report, without which the page won't print clean. The page then prints without its preview watermark.
 *
 * Workaround, labelled: the PDF is printed by the browser, so this lock is only as strong as the page's own code.
 * Each page carries its own watermark element that the preview puts back if it is removed (stampPages in
 * paged-preview.tsx), prints without a pass come out blank, and a faked answer has no pass; someone in the debugger
 * can still get round it. Server-made PDFs are the follow-up (card f6c9d02e). On staging the watermark always stays
 * (`watermark: true`).
 */
export async function POST(request: Request) {
  const body = await readCodeRequest(request);
  if (body instanceof Response) return body;
  const parsed = z
    .object({ ...codeFields, doc: projectDocSchema, printNonce: z.string().regex(printNoncePattern).optional() })
    .safeParse(body);
  if (!parsed.success) return Response.json({ error: "That draft couldn't be read." }, { status: 400 });
  const { code, deviceId, doc, printNonce } = parsed.data;
  const result = await applyCode({ code, deviceId, doc, use: "download" });
  if (!result.ok) return refused(request, result.reason);
  return Response.json(
    {
      downloadsLeft: result.downloadsLeft,
      watermark: Boolean(stagingStamp()),
      // Optional for a page still running the code from before passes, which doesn't ask for one.
      pass: printNonce ? signPrintPass(printNonce, identityOf(doc)) : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
