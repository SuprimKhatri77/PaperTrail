import { describe, expect, test } from "bun:test";

import { listHref, pageCount, pageParam, param, uuidParam } from "./list-params";

describe("list params", () => {
  test("param takes the first value, trimmed", () => {
    expect(param({ q: ["  micro ", "x"] }, "q")).toBe("micro");
    expect(param({}, "q")).toBe("");
  });

  test("pageParam falls back to 1 for anything malformed", () => {
    expect(pageParam({ page: "3" })).toBe(3);
    expect(pageParam({ page: "0" })).toBe(1);
    expect(pageParam({ page: "2.5" })).toBe(1);
    expect(pageParam({ page: "abc" })).toBe(1);
    expect(pageParam({ page: "99999" })).toBe(1000);
  });

  test("uuidParam rejects malformed ids", () => {
    expect(uuidParam({ id: "not-a-uuid" }, "id")).toBeNull();
    expect(uuidParam({ id: "0b6f4a52-7c1e-4d0e-9a51-2f3b9c8d1e00" }, "id")).toBe(
      "0b6f4a52-7c1e-4d0e-9a51-2f3b9c8d1e00",
    );
  });

  test("pageCount is at least one page", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
  });

  test("listHref changes, removes and drops page 1", () => {
    expect(listHref("/admin/resources", { q: "micro", page: "3" }, { page: 4 })).toBe(
      "/admin/resources?q=micro&page=4",
    );
    expect(listHref("/admin/resources", { q: "micro", page: "3" }, { page: 1 })).toBe("/admin/resources?q=micro");
    expect(listHref("/admin/resources", { q: "micro" }, { q: null })).toBe("/admin/resources");
  });
});

describe("in-memory lists", () => {
  test("matchesWords needs every word, in any of the texts", async () => {
    const { matchesWords } = await import("./list-params");
    expect(matchesWords("micro 101", "Microprocessor", "CMP 101")).toBe(true);
    expect(matchesWords("micro 102", "Microprocessor", "CMP 101")).toBe(false);
    expect(matchesWords("", "anything")).toBe(true);
  });

  test("slicePage takes one page", async () => {
    const { slicePage } = await import("./list-params");
    const rows = Array.from({ length: 30 }, (_, index) => index);
    expect(slicePage(rows, 2)).toEqual([25, 26, 27, 28, 29]);
  });
});
