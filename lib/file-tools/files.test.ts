import { describe, expect, test } from "bun:test";

import {
  fileKind,
  fitInside,
  formatBytes,
  keepRatio,
  limitLongSide,
  mmToPx,
  outputName,
  parsePageRanges,
  savedPercent,
  uniqueNames,
} from "./files";
import { safeTarget } from "./presets";

describe("parsePageRanges", () => {
  test("empty keeps every page", () => expect(parsePageRanges("  ", 3)).toEqual([1, 2, 3]));
  test("ranges and single pages, in the order written", () =>
    expect(parsePageRanges("4-5, 1, 2–3", 6)).toEqual([4, 5, 1, 2, 3]));
  test("open-ended ranges", () => {
    expect(parsePageRanges("5-", 7)).toEqual([5, 6, 7]);
    expect(parsePageRanges("-2", 7)).toEqual([1, 2]);
  });
  test("backwards ranges reverse", () => expect(parsePageRanges("3-1", 5)).toEqual([3, 2, 1]));
  test("pages past the end are dropped", () => expect(parsePageRanges("2, 9, 4-12", 5)).toEqual([2, 4, 5]));
  test("nonsense is null", () => {
    expect(parsePageRanges("abc", 5)).toBeNull();
    expect(parsePageRanges("1, x", 5)).toBeNull();
    expect(parsePageRanges("-", 5)).toBeNull();
  });
  test("nothing in range is an empty list", () => expect(parsePageRanges("9", 5)).toEqual([]));
});

describe("names", () => {
  test("outputName", () => {
    expect(outputName("IMG_2041.HEIC.jpg", "compressed", "webp")).toBe("IMG_2041.HEIC-compressed.webp");
    expect(outputName("scan", "", "pdf")).toBe("scan.pdf");
    expect(outputName(".jpg", "x", "png")).toBe(".jpg-x.png");
  });
  test("uniqueNames numbers repeats, ignoring case", () =>
    expect(uniqueNames(["a.jpg", "A.jpg", "b", "a.jpg", "b"])).toEqual([
      "a.jpg",
      "A (2).jpg",
      "b",
      "a (3).jpg",
      "b (2)",
    ]));
  test("fileKind falls back to the extension", () => {
    expect(fileKind({ name: "x.JPEG", type: "" })).toBe("image/jpeg");
    expect(fileKind({ name: "x.heic", type: "" })).toBe("heic");
    expect(fileKind({ name: "x", type: "application/pdf" })).toBe("application/pdf");
    expect(fileKind({ name: "x.gif", type: "image/gif" })).toBeNull();
  });
});

describe("sizes", () => {
  test("formatBytes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(200 * 1024)).toBe("200 KB");
    expect(formatBytes(3.25 * 1024 * 1024)).toBe("3.3 MB");
  });
  test("savedPercent", () => {
    expect(savedPercent(1000, 380)).toBe("−62%");
    expect(savedPercent(100, 105)).toBe("+5%");
  });
  test("fitInside keeps the shape and doesn't enlarge unless asked", () => {
    expect(fitInside({ width: 4000, height: 3000 }, { width: 1000, height: 1000 })).toEqual({
      width: 1000,
      height: 750,
    });
    expect(fitInside({ width: 400, height: 300 }, { width: 1000, height: 1000 })).toEqual({ width: 400, height: 300 });
    expect(fitInside({ width: 400, height: 300 }, { width: 1000, height: 1000 }, { enlarge: true })).toEqual({
      width: 1000,
      height: 750,
    });
  });
  test("limitLongSide and keepRatio", () => {
    expect(limitLongSide({ width: 3000, height: 4000 }, 2000)).toEqual({ width: 1500, height: 2000 });
    expect(limitLongSide({ width: 3000, height: 4000 }, null)).toEqual({ width: 3000, height: 4000 });
    expect(keepRatio({ width: 2400, height: 1800 }, { width: 1200 })).toEqual({ width: 1200, height: 900 });
    expect(keepRatio({ width: 2400, height: 1800 }, { height: 300 })).toEqual({ width: 400, height: 300 });
  });
  test("mmToPx: a 35 mm photo at 300 dpi", () => expect(mmToPx(35, 300)).toBe(413));
  test("safeTarget passes whether a form counts in 1000s or 1024s", () => {
    const target = safeTarget(200 * 1024);
    expect(target).toBeLessThanOrEqual(200 * 1000);
    expect(target).toBeGreaterThan(190 * 1000);
  });
});
