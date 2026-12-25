import { expect, test } from "bun:test";

import { absoluteUrl } from "@/lib/site";
import { buildSitemap } from "./sitemap-urls";

test("with no catalog entries, lists the 10 static pages, home first", () => {
  const sitemap = buildSitemap({ universities: [], programs: [], classes: [], subjects: [], resources: [] });
  expect(sitemap).toHaveLength(10);
  expect(sitemap[0].url).toBe(absoluteUrl("/"));
});

test("a university, program, term or class is listed only once it has a published paper or note", () => {
  const updatedAt = new Date("2026-01-01");
  const program = { slug: "bca", termSystem: "semester" as const, termCount: 3 };
  const empty = { slug: "bba", termSystem: "semester" as const, termCount: 2 };
  const paper = (kind: "question_paper" | "note" | "syllabus", term: number) => ({
    slug: `p-${kind}-${term}`,
    kind,
    subject: { slug: "maths", term },
    program,
    university: { slug: "pu" },
    schoolClass: null,
    updatedAt,
  });
  const urls = buildSitemap({
    universities: [
      { slug: "pu", updatedAt },
      { slug: "ku", updatedAt },
    ],
    programs: [
      { program, university: { slug: "pu" }, updatedAt },
      { program: empty, university: { slug: "pu" }, updatedAt },
    ],
    classes: [
      { slug: "class-10", updatedAt },
      { slug: "class-12", updatedAt },
    ],
    subjects: [],
    resources: [
      paper("question_paper", 1),
      paper("syllabus", 2),
      {
        slug: "2080",
        kind: "note",
        subject: { slug: "science", term: null },
        program: null,
        university: null,
        schoolClass: { slug: "class-10" },
        updatedAt,
      },
    ],
  }).map((entry) => new URL(entry.url).pathname);

  expect(urls).toContain("/u/pu");
  expect(urls).toContain("/u/pu/bca");
  expect(urls).toContain("/u/pu/bca/semester-1");
  expect(urls).toContain("/class/class-10");
  // A syllabus alone doesn't fill a term; no paper, no program; no subject, no university or class.
  for (const url of ["/u/pu/bca/semester-2", "/u/pu/bca/semester-3", "/u/pu/bba", "/u/ku", "/class/class-12"]) {
    expect(urls).not.toContain(url);
  }
});
