import { describe, expect, test } from "bun:test";

import { normalizeSearch, toPrefixQuery } from "./search-query";

describe("search query", () => {
  test("normalizeSearch keeps lowercased words only", () => {
    expect(normalizeSearch("  BCA  Sem-1: Micro'processor!! ")).toBe("bca sem 1 micro processor");
    expect(normalizeSearch("CMP 214")).toBe("cmp 214");
    expect(normalizeSearch("गणित कक्षा 10")).toBe("गणित कक्षा 10");
    expect(normalizeSearch("&|!:*()<->")).toBe("");
    expect(normalizeSearch("")).toBe("");
  });

  test("normalizeSearch caps word count and length", () => {
    expect(normalizeSearch("a b c d e f g h i j").split(" ")).toHaveLength(8);
    expect(normalizeSearch("x".repeat(100))).toHaveLength(40);
  });

  test("toPrefixQuery requires every word as a prefix", () => {
    expect(toPrefixQuery("bca sem 1")).toBe("bca:* & sem:* & 1:*");
    expect(toPrefixQuery("")).toBe("");
  });
});
