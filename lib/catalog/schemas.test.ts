import { describe, expect, test } from "bun:test";

import { programInput, resourceInput, subjectInput, universityInput } from "./schemas";

const uuid = "4f6b3f3e-8a3c-4f5e-9d1a-2b7c9e0a1d23";

describe("catalog input schemas", () => {
  test("empty optional text becomes null", () => {
    const parsed = universityInput.parse({
      name: "Pokhara University",
      slug: "pokhara-university",
      shortName: "",
      website: "",
    });
    expect(parsed.shortName).toBeNull();
    expect(parsed.website).toBeNull();
  });

  test("rejects non-http websites and bad slugs", () => {
    expect(universityInput.safeParse({ name: "X", slug: "x", website: "javascript:alert(1)" }).success).toBe(false);
    expect(universityInput.safeParse({ name: "X", slug: "Bad Slug" }).success).toBe(false);
  });

  test("programs need 1 to 12 terms", () => {
    const base = { universityId: uuid, name: "BCA", slug: "bca", level: "bachelor", termSystem: "semester" };
    expect(programInput.safeParse({ ...base, termCount: "8" }).success).toBe(true);
    expect(programInput.safeParse({ ...base, termCount: 0 }).success).toBe(false);
    expect(programInput.safeParse({ ...base, termCount: 13 }).success).toBe(false);
  });

  test("subjects belong to a program term or a class", () => {
    expect(
      subjectInput.safeParse({
        parent: "program",
        programId: uuid,
        term: 1,
        name: "Microprocessor",
        slug: "microprocessor",
      }).success,
    ).toBe(true);
    expect(
      subjectInput.safeParse({ parent: "program", programId: uuid, name: "Microprocessor", slug: "microprocessor" })
        .success,
    ).toBe(false);
    expect(subjectInput.safeParse({ parent: "class", classId: uuid, name: "Science", slug: "science" }).success).toBe(
      true,
    );
  });

  test("papers need a year; notes may have a unit", () => {
    expect(resourceInput.safeParse({ kind: "question_paper", subjectId: uuid }).success).toBe(false);
    const paper = resourceInput.parse({ kind: "question_paper", subjectId: uuid, year: "2024" });
    expect(paper.status).toBe("draft");
    expect(resourceInput.safeParse({ kind: "note", subjectId: uuid, unitNumber: 2, unitTitle: "Memory" }).success).toBe(
      true,
    );
  });

  test("a paper's years can be a range: its first year before its last, from 1950; only papers keep it", () => {
    const paper = (fields: object) => resourceInput.safeParse({ kind: "question_paper", subjectId: uuid, ...fields });
    expect(paper({ year: 2024, yearFrom: 2022 }).data).toMatchObject({ year: 2024, yearFrom: 2022 });
    for (const yearFrom of [2024, 2025, 1900]) {
      expect(paper({ year: 2024, yearFrom }).error?.issues.map((issue) => issue.path.join("."))).toEqual(["year"]);
    }
    expect(paper({ year: Number.NaN }).error?.issues[0].message).toBe(
      "Type a year like 2024, or a range like 2022-2024",
    );
    expect(resourceInput.parse({ kind: "syllabus", subjectId: uuid, year: 2024, yearFrom: 2022 })).not.toHaveProperty(
      "yearFrom",
    );
  });

  test("a syllabus needs no year and drops exam and unit fields", () => {
    const syllabus = resourceInput.parse({ kind: "syllabus", subjectId: uuid, examLabel: "Fall", unitNumber: 2 });
    expect(syllabus).toEqual({ kind: "syllabus", subjectId: uuid, status: "draft" });
    expect(resourceInput.safeParse({ kind: "syllabus", subjectId: uuid, year: "1800" }).success).toBe(false);
  });
});
