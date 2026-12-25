import type { MetadataRoute } from "next";

import { absoluteUrl, isProductionSite } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // Staging and previews: nothing may be crawled (next.config.ts also sends noindex on every response there).
  if (!isProductionSite()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/search", "/files/", "/offline"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
