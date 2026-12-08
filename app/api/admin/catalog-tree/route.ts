import { getCatalogTree } from "@/lib/admin/resource-queries";
import { getAdminSession } from "@/lib/auth/session";

/** Catalog structure for the upload picker (admins only, never cached). */
export async function GET() {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await getCatalogTree(), { headers: { "Cache-Control": "no-store" } });
}
