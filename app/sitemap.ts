import type { MetadataRoute } from "next";

import {
  classesHref,
  classHref,
  programHref,
  resourceHref,
  subjectHref,
  subjectPathOf,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { papersHref } from "@/lib/catalog/explore";
import { listSitemapEntries } from "@/lib/catalog/queries";
import { termNumbers } from "@/lib/catalog/terms";
import { absoluteUrl } from "@/lib/site";

/*
 * One sitemap holds up to 50,000 URLs. Past that, split it with
 * generateSitemaps (e.g. one per university).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await listSitemapEntries();
  const url = (path: string, lastModified?: Date) => ({ url: absoluteUrl(path), lastModified });

  return [
    url("/"),
    url("/overview"),
    url(universitiesHref),
    url(classesHref),
    url(papersHref),
    url("/tools/project-docs"),
    url("/tools/slides"),
    url("/privacy"),
    url("/terms"),
    url("/takedown"),
    ...entries.universities.map((row) => url(universityHref(row.slug), row.updatedAt)),
    ...entries.programs.flatMap((row) => [
      url(programHref(row.university.slug, row.program.slug), row.updatedAt),
      ...termNumbers(row.program.termCount).map((term) =>
        url(termHref(row.university.slug, row.program.slug, row.program.termSystem, term)),
      ),
    ]),
    ...entries.classes.map((row) => url(classHref(row.slug), row.updatedAt)),
    ...entries.subjects.flatMap((row) => {
      const path = subjectPathOf(row);
      return path ? [url(subjectHref(path), row.updatedAt)] : [];
    }),
    ...entries.resources.flatMap((row) => {
      const path = subjectPathOf(row);
      return path ? [url(resourceHref(path, row.slug), row.updatedAt)] : [];
    }),
  ];
}
