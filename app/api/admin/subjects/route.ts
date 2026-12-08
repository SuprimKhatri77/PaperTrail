import { findSubjectsForPicker, listRecentlyUsedSubjects } from "@/lib/admin/queries";
import { getAdminSession } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";

/**
 * Subjects for the upload picker (admins only, never cached):
 *   ?q=bca sem 1 micro   up to 12 matches over the subject and its place
 *   ?id=<uuid>           one subject (the one a link preselected)
 *   (nothing)            the subjects uploaded to most recently
 */
export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const q = (params.get("q") ?? "").slice(0, 100);
  const subjects = isUuid(id)
    ? await findSubjectsForPicker({ id })
    : q.trim()
      ? await findSubjectsForPicker({ q })
      : await listRecentlyUsedSubjects();
  return Response.json({ subjects }, { headers: { "Cache-Control": "no-store" } });
}
