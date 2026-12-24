import type { MetadataRoute } from "next";

import { listSitemapEntries } from "@/lib/catalog/queries";
import { buildSitemap } from "@/lib/seo/sitemap-urls";

/*
 * One sitemap holds up to 50,000 URLs. Past that, split it with
 * generateSitemaps (e.g. one per university).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap(await listSitemapEntries());
}
