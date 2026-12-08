import { describe, expect, test } from "bun:test";

import { isValidSlug, slugify } from "./slug";

describe("slugify", () => {
  test("lowercases and joins words with hyphens", () => {
    expect(slugify("Bachelor of Computer Application")).toBe("bachelor-of-computer-application");
    expect(slugify("  Pokhara   University ")).toBe("pokhara-university");
  });

  test("strips accents and punctuation", () => {
    expect(slugify("Física & Química (I)")).toBe("fisica-and-quimica-i");
  });

  test("returns empty for scripts it cannot transliterate", () => {
    expect(slugify("नेपाली")).toBe("");
  });

  test("cuts long input at a word boundary", () => {
    const slug = slugify("word ".repeat(40), 30);
    expect(slug.length).toBeLessThanOrEqual(30);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("isValidSlug", () => {
  test("accepts lowercase words joined by single hyphens", () => {
    expect(isValidSlug("semester-1")).toBe(true);
    expect(isValidSlug("Semester-1")).toBe(false);
    expect(isValidSlug("a--b")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });
});
