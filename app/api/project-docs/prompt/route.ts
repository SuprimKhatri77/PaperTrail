import { z } from "zod";

import { codeFields, readCodeRequest, refused } from "@/lib/codes/request";
import { applyCode } from "@/lib/codes/rules";
import { agentPrompt } from "@/lib/project-docs/agent-prompt";
import { projectDocSchema } from "@/lib/project-docs/model";

/** POST /api/project-docs/prompt { code, deviceId, doc }: the "Write with AI" prompt, for an AI prompt tier code. */
export async function POST(request: Request) {
  const body = await readCodeRequest(request);
  if (body instanceof Response) return body;
  const parsed = z.object({ ...codeFields, doc: projectDocSchema }).safeParse(body);
  if (!parsed.success) return Response.json({ error: "That draft couldn't be read." }, { status: 400 });
  const { code, deviceId, doc } = parsed.data;
  const result = await applyCode({ code, deviceId, doc, use: "prompt" });
  if (!result.ok) return refused(request, result.reason);
  return Response.json({ prompt: agentPrompt(doc) }, { headers: { "Cache-Control": "no-store" } });
}
