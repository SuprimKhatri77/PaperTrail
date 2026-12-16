import { describe, expect, test } from "bun:test";

import { exploreHref, hasActiveFilters, parseExploreParams, parseWhere } from "./explore";

describe("parseExploreParams", () => {
  test("defaults", () => {
    expect(parseExploreParams({})).toEqual({ q: "", kind: null, where: null, year: null, sort: "added", page: 1 });
  });

  test("reads every filter", () => {
    expect(
      parseExploreParams({
        q: " micro ",
        kind: "paper",
        where: "u/pokhara-university/bca",
        year: "2080",
        sort: "views",
        page: "3",
      }),
    ).toEqual({
      q: "micro",
      kind: "paper",
      where: { kind: "program", university: "pokhara-university", program: "bca" },
      year: 2080,
      sort: "views",
      page: 3,
    });
  });

  test("drops malformed values", () => {
    expect(parseExploreParams({ kind: "exam", where: "u/../etc", year: "20", sort: "name", page: "-1" })).toEqual({
      q: "",
      kind: null,
      where: null,
      year: null,
      sort: "added",
      page: 1,
    });
    expect(parseExploreParams({ page: "1.5", year: "2024.5" })).toMatchObject({ page: 1, year: null });
    expect(parseExploreParams({ page: "999999" }).page).toBe(1000);
  });

  test("takes the first of repeated params and caps the query", () => {
    expect(parseExploreParams({ kind: "syllabus" }).kind).toBe("syllabus");
    expect(parseExploreParams({ kind: ["note", "paper"], q: "x".repeat(300) })).toMatchObject({
      kind: "note",
      q: "x".repeat(100),
    });
  });
});

describe("parseWhere", () => {
  test("university, program and class", () => {
    expect(parseWhere("u/tu")).toEqual({ kind: "university", university: "tu" });
    expect(parseWhere("class/class-10")).toEqual({ kind: "class", schoolClass: "class-10" });
    expect(parseWhere("class/a/b")).toBeNull();
    expect(parseWhere("x/tu")).toBeNull();
    expect(parseWhere("u/TU")).toBeNull();
    expect(parseWhere("")).toBeNull();
  });
});

describe("exploreHref", () => {
  const base = parseExploreParams({});

  test("leaves defaults out", () => {
    expect(exploreHref(base)).toBe("/papers");
    expect(hasActiveFilters(base)).toBe(false);
  });

  test("round-trips through the parser", () => {
    const filters = parseExploreParams({
      q: "cmp 214",
      kind: "note",
      where: "u/pu/bca",
      year: "2024",
      sort: "year",
      page: "2",
    });
    const href = exploreHref(filters);
    expect(href).toBe("/papers?q=cmp+214&kind=note&where=u/pu/bca&year=2024&sort=year&page=2");
    const params = Object.fromEntries(new URLSearchParams(href.split("?")[1]));
    expect(parseExploreParams(params)).toEqual(filters);
  });

  test("applies changes", () => {
    expect(exploreHref({ ...base, page: 4 }, { kind: "paper", page: 1 })).toBe("/papers?kind=paper");
  });
});
