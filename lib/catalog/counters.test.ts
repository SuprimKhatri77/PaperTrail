import { describe, expect, test } from "bun:test";

import { isResourceId, parseBatch } from "./counters";

const a = "4b7c2a7e-6d1f-4a8e-9f0a-1c2d3e4f5a6b";
const b = "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4";

describe("counters", () => {
  test("isResourceId accepts only UUIDs", () => {
    expect(isResourceId(a)).toBe(true);
    expect(isResourceId("not-a-uuid")).toBe(false);
    expect(isResourceId(`${a}x`)).toBe(false);
  });

  test("parseBatch folds a flat HGETALL reply into per-resource totals", () => {
    const totals = parseBatch([`v:${a}`, "3", `d:${a}`, 2, `v:${b}`, "1"]);
    expect(totals.get(a)).toEqual({ views: 3, downloads: 2 });
    expect(totals.get(b)).toEqual({ views: 1, downloads: 0 });
  });

  test("parseBatch also accepts an object reply", () => {
    expect(parseBatch({ [`d:${b}`]: "4" }).get(b)).toEqual({ views: 0, downloads: 4 });
  });

  test("parseBatch drops junk fields and counts", () => {
    const totals = parseBatch([`v:nope`, "1", `x:${a}`, "1", `v:${a}`, "-2", `d:${a}`, "1.5", `v:${b}`, "abc"]);
    expect(totals.size).toBe(0);
    expect(parseBatch(null).size).toBe(0);
    expect(parseBatch([]).size).toBe(0);
  });
});
