import { describe, expect, test } from "bun:test";

import { dedupeSlug, defaultResourceTitle, formatFileSize, resourceSlug, withSubject } from "./resources";

describe("defaultResourceTitle", () => {
  test("papers use year and exam label", () => {
    expect(defaultResourceTitle({ kind: "question_paper", year: 2024, examLabel: "Fall regular" })).toBe(
      "2024 Fall regular",
    );
    expect(defaultResourceTitle({ kind: "question_paper", year: 2023 })).toBe("2023");
    expect(defaultResourceTitle({ kind: "question_paper", year: 2024, yearFrom: 2022, examLabel: "Fall" })).toBe(
      "2022–2024 Fall",
    );
  });

  test("notes use the unit, or fall back to complete notes", () => {
    expect(defaultResourceTitle({ kind: "note", unitNumber: 3, unitTitle: "Memory" })).toBe("Unit 3: Memory");
    expect(defaultResourceTitle({ kind: "note", unitNumber: 2 })).toBe("Unit 2");
    expect(defaultResourceTitle({ kind: "note" })).toBe("Complete notes");
  });

  test("a syllabus is named by the year it took effect, when given", () => {
    expect(defaultResourceTitle({ kind: "syllabus", year: 2023 })).toBe("Syllabus (2023)");
    expect(defaultResourceTitle({ kind: "syllabus" })).toBe("Syllabus");
  });
});

describe("resourceSlug", () => {
  test("papers slug by year and label", () => {
    expect(resourceSlug({ kind: "question_paper", title: "x", year: 2024, examLabel: "Spring back" })).toBe(
      "2024-spring-back",
    );
    expect(resourceSlug({ kind: "question_paper", title: "x", year: 2024, yearFrom: 2022, examLabel: "Fall" })).toBe(
      "2022-2024-fall",
    );
  });

  test("unit notes do not repeat the unit prefix", () => {
    expect(resourceSlug({ kind: "note", title: "Unit 3: Memory", unitNumber: 3 })).toBe("unit-3-memory");
  });

  test("a syllabus slugs by its title", () => {
    expect(resourceSlug({ kind: "syllabus", title: "Syllabus (2023)", year: 2023 })).toBe("syllabus-2023");
    expect(resourceSlug({ kind: "syllabus", title: "" })).toBe("syllabus");
  });
});

describe("dedupeSlug", () => {
  test("adds the first free numeric suffix", () => {
    expect(dedupeSlug("2024", [])).toBe("2024");
    expect(dedupeSlug("2024", ["2024", "2024-2"])).toBe("2024-3");
  });
});

describe("formatFileSize", () => {
  test("uses the largest sensible unit", () => {
    expect(formatFileSize(900)).toBe("900 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(formatFileSize(24 * 1024 * 1024)).toBe("24 MB");
  });
});

describe("withSubject", () => {
  test("leads with the subject unless the title names it already", () => {
    expect(withSubject("Mathematics I", "2026")).toBe("Mathematics I\u00a0· 2026");
    expect(withSubject("Mathematics I", "Syllabus")).toBe("Mathematics I\u00a0· Syllabus");
    expect(withSubject("Mathematics I", "mathematics i model questions")).toBe("mathematics i model questions");
  });
});
