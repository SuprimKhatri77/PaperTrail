import { describe, expect, test } from "bun:test";

import {
  pageUrls,
  placeFacts,
  resourceCard,
  resourceMetadata,
  resourceSummary,
  subjectCard,
  subjectMetadata,
} from "./page-meta";
import { clampText } from "./share-image";

const programSubject = {
  slug: "basic-mathematics",
  name: "Basic Mathematics",
  parent: "program" as const,
  term: 1,
  university: { id: "u", slug: "pokhara-university", name: "Pokhara University", shortName: "PU" },
  program: {
    id: "p",
    slug: "bca",
    name: "Bachelor of Computer Application",
    shortName: "BCA",
    termSystem: "semester" as const,
    termCount: 8,
  },
};

const classSubject = {
  slug: "english",
  name: "English",
  parent: "class" as const,
  term: null,
  schoolClass: { id: "c", slug: "class-10", name: "Class 10", grade: 10 },
};

/** What a subject page with one paper published holds, for its metadata. */
const published = { papers: [{}], notes: [], syllabi: [] };

describe("subjectMetadata", () => {
  test("a subject with nothing published stays out of search, and one with anything is indexed", () => {
    const none = { papers: [], notes: [], syllabi: [] };
    expect(subjectMetadata({ ...programSubject, ...none }).robots).toEqual({ index: false, follow: true });
    for (const kind of ["papers", "notes", "syllabi"] as const) {
      expect(subjectMetadata({ ...programSubject, ...none, [kind]: [{}] }).robots).toBeUndefined();
    }
  });

  test("leads with the subject, then the short context students search with", () => {
    const meta = subjectMetadata({ ...programSubject, ...published });
    expect(meta.title).toBe("Basic Mathematics old questions and notes · PU BCA Semester 1");
    expect(meta.description).toContain("Basic Mathematics, BCA Semester 1 at Pokhara University");
    expect(meta.alternates?.canonical).toBe("/u/pokhara-university/bca/semester-1/basic-mathematics");
    expect(meta.openGraph?.url).toBe("/u/pokhara-university/bca/semester-1/basic-mathematics");
  });

  test("a school subject names its class", () => {
    const meta = subjectMetadata({ ...classSubject, ...published });
    expect(meta.title).toBe("English old questions and notes · Class 10");
    expect(meta.alternates?.canonical).toBe("/class/class-10/english");
  });

  test("falls back to the full university name without a short one", () => {
    const meta = subjectMetadata({
      ...programSubject,
      ...published,
      university: { ...programSubject.university, shortName: null },
    });
    expect(meta.title).toBe("Basic Mathematics old questions and notes · Pokhara University BCA Semester 1");
  });
});

describe("resourceMetadata", () => {
  const paper = {
    kind: "question_paper" as const,
    title: "2023 Fall regular",
    slug: "2023-fall-regular",
    description: null,
    subject: programSubject,
  };

  test("a paper: subject, 'question paper', its exam, then the context; canonical from the rows", () => {
    const meta = resourceMetadata(paper);
    expect(meta.title).toBe("Basic Mathematics question paper 2023 Fall regular · PU BCA Semester 1");
    expect(meta.description).toBe(resourceSummary(paper));
    expect(meta.alternates?.canonical).toBe("/u/pokhara-university/bca/semester-1/basic-mathematics/2023-fall-regular");
  });

  test("a note's unit follows a comma, and its summary says 'them'", () => {
    const note = { ...paper, kind: "note" as const, title: "Unit 2: Limits", slug: "unit-2-limits" };
    expect(resourceMetadata(note).title).toBe("Basic Mathematics notes, Unit 2: Limits · PU BCA Semester 1");
    expect(resourceSummary(note)).toBe(
      "Basic Mathematics notes, Unit 2: Limits, for BCA Semester 1 at Pokhara University. Read them here or download them.",
    );
  });

  test('a syllabus titled "Syllabus" says it once, and a title naming its kind drops the word', () => {
    const syllabus = { ...paper, kind: "syllabus" as const, title: "Syllabus", slug: "syllabus" };
    expect(resourceMetadata(syllabus).title).toBe("Basic Mathematics syllabus · PU BCA Semester 1");
    expect(resourceSummary(syllabus)).toBe(
      "Basic Mathematics syllabus, for BCA Semester 1 at Pokhara University. Read it here or download it.",
    );
    const dated = { ...syllabus, title: "Syllabus 2024" };
    expect(resourceMetadata(dated).title).toBe("Basic Mathematics Syllabus 2024 · PU BCA Semester 1");
    expect(resourceSummary(dated)).toBe(
      "Basic Mathematics Syllabus 2024, for BCA Semester 1 at Pokhara University. Read it here or download it.",
    );
  });

  test("the resource's own description wins", () => {
    expect(resourceMetadata({ ...paper, description: "Set A and Set B." }).description).toBe("Set A and Set B.");
  });

  test("a school paper", () => {
    const meta = resourceMetadata({ ...paper, title: "2016 SEE", slug: "2016-see", subject: classSubject });
    expect(meta.title).toBe("English question paper 2016 SEE · Class 10");
    expect(meta.alternates?.canonical).toBe("/class/class-10/english/2016-see");
  });
});

describe("pageUrls", () => {
  test("the share link is the page's own, and keeps the layout's site name", () => {
    const meta = pageUrls("/class/class-10");
    expect(meta.alternates?.canonical).toBe("/class/class-10");
    expect(meta.openGraph).toMatchObject({ url: "/class/class-10", siteName: "Hernehoraa", type: "website" });
  });

  test("a page without its own card gets the site's, and one with its own keeps it", () => {
    const images = (meta: ReturnType<typeof pageUrls>) => (meta.openGraph as { images?: unknown } | undefined)?.images;
    expect(images(pageUrls("/pricing"))).toEqual([expect.objectContaining({ url: "/opengraph-image" })]);
    expect(images(pageUrls("/class/class-10", { ownCard: true }))).toBeUndefined();
  });

  test("no path, no links", () => {
    expect(pageUrls(null)).toEqual({});
  });
});

describe("share cards", () => {
  const files = [{ kind: "pdf" as const, sizeBytes: 1_200_000, pageCount: null }];

  test("a paper: the subject, its exam with the marker, then where it belongs", () => {
    const card = resourceCard({ kind: "question_paper", title: "2023 Fall regular", subject: programSubject, files });
    expect(card).toMatchObject({
      eyebrow: "Question paper",
      title: "Basic Mathematics",
      highlight: "2023 Fall regular",
      context: "BCA Semester 1 at Pokhara University",
    });
    expect(card.facts[0]).toStartWith("PDF");
  });

  test("a note says notes, a school subject names its class", () => {
    const card = resourceCard({ kind: "note", title: "Unit 2: Limits", subject: classSubject, files: [] });
    expect(card).toMatchObject({ eyebrow: "Notes", context: "Class 10" });
  });

  test("a subject counts its papers and notes", () => {
    const card = subjectCard({ ...programSubject, papers: [1, 2], notes: [1] });
    expect(card.facts.slice(0, 2)).toEqual(["2 question papers", "1 note"]);
  });

  test("a place adds up its subjects' papers and notes", () => {
    expect(
      placeFacts([
        { paperCount: 3, noteCount: 0 },
        { paperCount: 1, noteCount: 1 },
      ]),
    ).toEqual(["2 subjects", "4 question papers", "1 note"]);
  });

  test("long text is cut at a word with an ellipsis", () => {
    expect(clampText("Short", 10)).toBe("Short");
    const cut = clampText("Fundamentals of Professional Ethics, Environmental Studies", 40);
    expect(cut).toBe("Fundamentals of Professional Ethics…");
    expect(cut.length).toBeLessThanOrEqual(40);
  });
});
