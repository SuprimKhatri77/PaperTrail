import { expect, test } from "bun:test";

import { absoluteUrl } from "@/lib/site";
import { buildSitemap } from "./sitemap-urls";

test("with no catalog entries, lists the 9 static pages, home first", () => {
  const sitemap = buildSitemap({ universities: [], programs: [], classes: [], subjects: [], resources: [] });
  expect(sitemap).toHaveLength(9);
  expect(sitemap[0].url).toBe(absoluteUrl("/"));
});
