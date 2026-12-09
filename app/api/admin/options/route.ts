import { type FilterSource, filterSources, findFilterOptions } from "@/lib/admin/queries";
import { getAdminSession } from "@/lib/auth/session";
import { pageParam } from "@/lib/list-params";

/**
 * Options for the admin lists' searchable filter dropdowns (admins only,
 * never cached), 20 at a time:
 *   ?source=programs&q=bca&page=2
 * Returns { options: [{ value, label, detail }], nextPage: number | null }.
 */
export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const source = params.get("source") as FilterSource;
  if (!filterSources.includes(source)) return Response.json({ error: "Unknown source" }, { status: 400 });

  const q = (params.get("q") ?? "").slice(0, 100);
  const page = pageParam({ page: params.get("page") ?? undefined });
  const result = await findFilterOptions(source, { q, page });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
