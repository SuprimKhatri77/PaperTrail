import { describe, expect, test } from "bun:test";

import { resourceMetadata, resourceSummary, subjectMetadata } from "./page-meta";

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

describe("subjectMetadata", () => {
  test("leads with the subject, then the short context students search with", () => {
    const meta = subjectMetadata(programSubject);
    expect(meta.title).toBe("Basic Mathematics question papers and notes · PU BCA Semester 1");
    expect(meta.description).toContain("Basic Mathematics, BCA Semester 1 at Pokhara University");
    expect(meta.alternates?.canonical).toBe("/u/pokhara-university/bca/semester-1/basic-mathematics");
  });

  test("a school subject names its class", () => {
    const meta = subjectMetadata(classSubject);
    expect(meta.title).toBe("English question papers and notes · Class 10");
    expect(meta.alternates?.canonical).toBe("/class/class-10/english");
  });

  test("falls back to the full university name without a short one", () => {
    const meta = subjectMetadata({ ...programSubject, university: { ...programSubject.university, shortName: null } });
    expect(meta.title).toBe("Basic Mathematics question papers and notes · Pokhara University BCA Semester 1");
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

  test("the resource's own description wins", () => {
    expect(resourceMetadata({ ...paper, description: "Set A and Set B." }).description).toBe("Set A and Set B.");
  });

  test("a school paper", () => {
    const meta = resourceMetadata({ ...paper, title: "2016 SEE", slug: "2016-see", subject: classSubject });
    expect(meta.title).toBe("English question paper 2016 SEE · Class 10");
    expect(meta.alternates?.canonical).toBe("/class/class-10/english/2016-see");
  });
});
