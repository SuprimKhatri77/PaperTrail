import type { MetadataRoute } from "next";

import {
  classesHref,
  classHref,
  programHref,
  questionsHref,
  resourceHref,
  subjectHref,
  subjectPathOf,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { papersHref } from "@/lib/catalog/explore";
import { fileToolHref, fileTools, fileToolsHref } from "@/lib/file-tools/catalog";
import type { querySitemapEntries } from "@/lib/catalog/queries";
import { termNumbers } from "@/lib/catalog/terms";
import { absoluteUrl } from "@/lib/site";

/**
 * Every public URL, shared by the sitemap and IndexNow so they never disagree. A university, program, term or class
 * is listed once something under it has a published paper or note: until then its page is noindex (placeRobots in
 * components/site/page-meta.ts).
 */
export function buildSitemap(entries: Awaited<ReturnType<typeof querySitemapEntries>>): MetadataRoute.Sitemap {
  const url = (path: string, lastModified?: Date) => ({ url: absoluteUrl(path), lastModified });
  const filled = {
    universities: new Set<string>(),
    programs: new Set<string>(),
    terms: new Set<string>(),
    classes: new Set<string>(),
  };
  for (const row of entries.resources) {
    if (row.kind !== "question_paper" && row.kind !== "note") continue;
    if (row.schoolClass?.slug) filled.classes.add(row.schoolClass.slug);
    if (row.university?.slug && row.program?.slug) {
      filled.universities.add(row.university.slug);
      filled.programs.add(`${row.university.slug}/${row.program.slug}`);
      filled.terms.add(`${row.university.slug}/${row.program.slug}/${row.subject.term}`);
    }
  }

  return [
    url("/"),
    url(universitiesHref),
    url(classesHref),
    url(papersHref),
    url("/proposal-report"),
    url("/slides"),
    url("/tools/slides"),
    url(fileToolsHref),
    ...fileTools.map((tool) => url(fileToolHref(tool.slug))),
    url("/pricing"),
    url("/privacy"),
    url("/terms"),
    url("/takedown"),
    ...entries.universities
      .filter((row) => filled.universities.has(row.slug))
      .map((row) => url(universityHref(row.slug), row.updatedAt)),
    ...entries.programs.flatMap((row) => {
      const key = `${row.university.slug}/${row.program.slug}`;
      if (!filled.programs.has(key)) return [];
      return [
        url(programHref(row.university.slug, row.program.slug), row.updatedAt),
        ...termNumbers(row.program.termCount)
          .filter((term) => filled.terms.has(`${key}/${term}`))
          .map((term) => url(termHref(row.university.slug, row.program.slug, row.program.termSystem, term))),
      ];
    }),
    ...entries.classes
      .filter((row) => filled.classes.has(row.slug))
      .map((row) => url(classHref(row.slug), row.updatedAt)),
    ...entries.subjects.flatMap((row) => {
      const path = subjectPathOf(row);
      if (!path) return [];
      // Its questions page, once it has repeated questions (one with practice ones only is noindex).
      const questions =
        row.repeatedQuestions > 0 ? [url(questionsHref(path), row.questionsUpdatedAt ?? undefined)] : [];
      return [url(subjectHref(path), row.updatedAt), ...questions];
    }),
    ...entries.resources.flatMap((row) => {
      const path = subjectPathOf(row);
      return path ? [url(resourceHref(path, row.slug), row.updatedAt)] : [];
    }),
  ];
}
