import { z } from "zod";

import { codeFields, readCodeRequest, refused } from "@/lib/codes/request";
import { applyCode } from "@/lib/codes/rules";
import { docKinds } from "@/lib/project-docs/model";

/**
 * POST /api/codes/check { code, deviceId, kind }: whether a code works for this kind of document on this device,
 * and its tier, for the code dialog. Records nothing.
 */
export async function POST(request: Request) {
  const body = await readCodeRequest(request);
  if (body instanceof Response) return body;
  const parsed = z.object({ ...codeFields, kind: z.enum(docKinds) }).safeParse(body);
  if (!parsed.success) return Response.json({ error: "Send code, deviceId and kind." }, { status: 400 });
  const { code, deviceId, kind } = parsed.data;
  const result = await applyCode({ code, deviceId, doc: { kind }, use: "check" });
  if (!result.ok) return refused(request, result.reason);
  return Response.json({ tier: result.tier, downloadsLeft: result.downloadsLeft });
}
