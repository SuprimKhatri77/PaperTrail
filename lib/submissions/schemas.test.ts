import { describe, expect, test } from "bun:test";

import { submissionInput } from "./schemas";

const base = {
  subjectId: "8a6e0804-2bd0-4672-b79a-d97358ff3570",
  kind: "question_paper" as const,
  year: 2024,
  fileKeys: ["key-1"],
};

function errors(input: unknown) {
  const result = submissionInput.safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
}

describe("submissionInput", () => {
  test("accepts a paper with only the required parts", () => {
    const result = submissionInput.parse(base);
    expect(result.year).toBe(2024);
    expect(result.name).toBeUndefined();
    expect(result.email).toBeUndefined();
  });

  test("a question paper needs its year; notes don't", () => {
    expect(errors({ ...base, year: null })).toEqual({ year: "Which year's exam is it? e.g. 2024" });
    expect(submissionInput.safeParse({ ...base, kind: "note", year: null }).success).toBe(true);
  });

  test("rejects years out of range or not a number", () => {
    expect(errors({ ...base, year: 1900 })).toHaveProperty("year");
    expect(errors({ ...base, year: 2201 })).toHaveProperty("year");
    // A Bikram Sambat year, as Nepali papers print them.
    expect(errors({ ...base, year: 2081 })).not.toHaveProperty("year");
    expect(errors({ ...base, year: Number.NaN })).toHaveProperty("year");
  });

  test("only papers keep an exam label", () => {
    expect(submissionInput.parse({ ...base, examLabel: " Fall regular " }).examLabel).toBe("Fall regular");
    expect(submissionInput.parse({ ...base, kind: "note", examLabel: "Fall" }).examLabel).toBeNull();
  });

  test("empty name and email become null, and are trimmed", () => {
    const result = submissionInput.parse({ ...base, name: "  ", email: "" });
    expect(result.name).toBeNull();
    expect(result.email).toBeNull();
    expect(submissionInput.parse({ ...base, name: " Sita ", email: " sita@example.com " })).toMatchObject({
      name: "Sita",
      email: "sita@example.com",
    });
  });

  test("validates the email and the name", () => {
    expect(errors({ ...base, email: "not-an-email" })).toEqual({ email: "That email doesn't look right" });
    expect(errors({ ...base, name: "<script>" })).toEqual({ name: "Just your name, no symbols" });
    expect(errors({ ...base, name: "x".repeat(81) })).toHaveProperty("name");
  });

  test("needs at least one file, and at most a resource's worth", () => {
    expect(errors({ ...base, fileKeys: [] })).toHaveProperty("fileKeys");
    expect(errors({ ...base, fileKeys: Array.from({ length: 31 }, (_, i) => `k${i}`) })).toHaveProperty("fileKeys");
  });

  test("students can't send a syllabus", () => {
    expect(errors({ ...base, kind: "syllabus" })).toHaveProperty("kind");
  });
});
