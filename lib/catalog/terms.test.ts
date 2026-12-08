import { describe, expect, test } from "bun:test";

import { parseTermSlug, termLabel, termNumbers, termSlug } from "./terms";

describe("terms", () => {
  test("labels follow the program's term system", () => {
    expect(termLabel("semester", 3)).toBe("Semester 3");
    expect(termLabel("annual", 2)).toBe("Year 2");
    expect(termSlug("annual", 2)).toBe("year-2");
  });

  test("parses only slugs that exist in the program", () => {
    expect(parseTermSlug("semester", 8, "semester-8")).toBe(8);
    expect(parseTermSlug("semester", 8, "semester-9")).toBeNull();
    expect(parseTermSlug("semester", 8, "semester-0")).toBeNull();
    expect(parseTermSlug("semester", 8, "year-1")).toBeNull();
    expect(parseTermSlug("annual", 4, "year-01x")).toBeNull();
  });

  test("lists every term number", () => {
    expect(termNumbers(4)).toEqual([1, 2, 3, 4]);
  });
});
