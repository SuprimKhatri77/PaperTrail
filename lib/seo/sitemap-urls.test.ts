import { expect, test } from "bun:test";

import { absoluteUrl } from "@/lib/site";
import { buildSitemap } from "./sitemap-urls";

test("with no catalog entries, lists the 11 static pages and the file tools, home first", () => {
  const sitemap = buildSitemap({ universities: [], programs: [], classes: [], subjects: [], resources: [] });
  // 11 pages, then /tools and its 8 tools.
  expect(sitemap).toHaveLength(20);
  expect(sitemap[0].url).toBe(absoluteUrl("/"));
  expect(sitemap.map((entry) => entry.url)).toContain(absoluteUrl("/tools/compress-image"));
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

test("a subject's questions page is listed once it has repeated questions, dated by its newest change", () => {
  const updatedAt = new Date("2026-01-01");
  const questionsUpdatedAt = new Date("2026-02-01");
  const program = { slug: "bca", termSystem: "semester" as const, termCount: 1 };
  const subject = (slug: string, repeatedQuestions: number) => ({
    subject: { slug, term: 1 },
    program,
    university: { slug: "pu" },
    schoolClass: null,
    updatedAt,
    repeatedQuestions,
    questionsUpdatedAt: repeatedQuestions ? questionsUpdatedAt : null,
  });
  const sitemap = buildSitemap({
    universities: [],
    programs: [],
    classes: [],
    subjects: [subject("maths", 3), subject("english", 0)],
    resources: [],
  });
  const byPath = new Map(sitemap.map((entry) => [new URL(entry.url).pathname, entry]));
  expect(byPath.get("/u/pu/bca/semester-1/maths/questions")?.lastModified).toEqual(questionsUpdatedAt);
  expect(byPath.has("/u/pu/bca/semester-1/maths")).toBe(true);
  expect(byPath.has("/u/pu/bca/semester-1/english")).toBe(true);
  expect(byPath.has("/u/pu/bca/semester-1/english/questions")).toBe(false);
});
