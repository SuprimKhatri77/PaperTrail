import { describe, expect, test } from "bun:test";

import { pageSizes, type Size } from "./files";
import { MAX_QUALITY, MIN_QUALITY, placeOnPage, planMerge, searchTarget } from "./layout";

/** A pretend encoder: bytes grow with pixels and quality, like JPEG roughly does. */
function fakeEncoder(bytesPerPixelAtFull = 1) {
  const calls: { size: Size; quality: number }[] = [];
  return {
    calls,
    encode: async (size: Size, quality: number) => {
      calls.push({ size, quality });
      return { bytes: Math.round(size.width * size.height * bytesPerPixelAtFull * quality) };
    },
  };
}

describe("searchTarget", () => {
  test("keeps full quality when that already fits", async () => {
    const { encode } = fakeEncoder(0.01);
    const found = await searchTarget({
      natural: { width: 100, height: 100 },
      maxSide: null,
      target: 1000,
      lossy: true,
      encode,
    });
    expect(found).toMatchObject({ fits: true, quality: MAX_QUALITY, size: { width: 100, height: 100 } });
  });

  test("finds the highest quality under the target at full size", async () => {
    const { encode } = fakeEncoder(1);
    const target = 7000; // 100×100 at q 0.7
    const found = await searchTarget({
      natural: { width: 100, height: 100 },
      maxSide: null,
      target,
      lossy: true,
      encode,
    });
    expect(found.fits).toBe(true);
    expect(found.size).toEqual({ width: 100, height: 100 });
    expect(found.result.bytes).toBeLessThanOrEqual(target);
    expect(found.quality).toBeGreaterThan(0.66);
  });

  test("shrinks the pixels when even the lowest quality is too big", async () => {
    const { encode } = fakeEncoder(1);
    const target = 1000; // needs far fewer than 100×100 pixels at q 0.4
    const found = await searchTarget({
      natural: { width: 100, height: 100 },
      maxSide: null,
      target,
      lossy: true,
      encode,
    });
    expect(found.fits).toBe(true);
    expect(found.result.bytes).toBeLessThanOrEqual(target);
    expect(found.size.width).toBeLessThan(100);
    expect(found.quality).toBeGreaterThanOrEqual(MIN_QUALITY);
  });

  test("lossless only shrinks", async () => {
    const { encode, calls } = fakeEncoder(1);
    const found = await searchTarget({
      natural: { width: 200, height: 100 },
      maxSide: null,
      target: 5000,
      lossy: false,
      encode,
    });
    expect(found.fits).toBe(true);
    expect(calls.every((call) => call.quality === 1)).toBe(true);
    expect(found.size.width / found.size.height).toBeCloseTo(2, 0);
  });

  test("gives back the smallest try when nothing fits", async () => {
    const encode = async () => ({ bytes: 10_000 });
    const found = await searchTarget({
      natural: { width: 500, height: 500 },
      maxSide: null,
      target: 10,
      lossy: true,
      encode,
    });
    expect(found.fits).toBe(false);
  });

  test("starts from maxSide", async () => {
    const { encode, calls } = fakeEncoder(0.0001);
    await searchTarget({ natural: { width: 4000, height: 2000 }, maxSide: 1000, target: 1e9, lossy: true, encode });
    expect(calls[0]!.size).toEqual({ width: 1000, height: 500 });
  });
});

describe("planMerge", () => {
  const sizes = [
    { width: 400, height: 200 },
    { width: 100, height: 100 },
  ];
  test("a row shares the smallest height", () => {
    const plan = planMerge(sizes, "row", 10);
    expect(plan.rects.map((rect) => rect.height)).toEqual([100, 100]);
    expect(plan.rects[0]).toEqual({ x: 10, y: 10, width: 200, height: 100 });
    expect(plan.rects[1]!.x).toBe(220);
    expect(plan).toMatchObject({ width: 330, height: 120 });
  });
  test("a column shares the smallest width", () => {
    const plan = planMerge(sizes, "column", 0);
    expect(plan.rects.map((rect) => rect.width)).toEqual([100, 100]);
    expect(plan).toMatchObject({ width: 100, height: 150 });
  });
  test("a grid centres each in an equal cell as big as the smallest image's longer side", () => {
    const plan = planMerge([...sizes, ...sizes], "grid", 0);
    expect(plan).toMatchObject({ width: 200, height: 200 });
    expect(plan.rects[0]).toEqual({ x: 0, y: 25, width: 100, height: 50 });
    expect(plan.rects[3]).toEqual({ x: 100, y: 100, width: 100, height: 100 });
  });
  test("caps the longer side", () => {
    const plan = planMerge(
      [
        { width: 5000, height: 5000 },
        { width: 5000, height: 5000 },
      ],
      "row",
      0,
      6000,
    );
    expect(plan.width).toBe(6000);
    expect(plan.height).toBe(3000);
  });
});

describe("placeOnPage", () => {
  test("auto turns A4 to match a landscape photo and centres it", () => {
    const { page, box } = placeOnPage({ width: 4000, height: 3000 }, pageSizes.a4, "auto", 0);
    expect(page.width).toBeGreaterThan(page.height);
    expect(box.width).toBeCloseTo(page.height * (4 / 3), 3);
    expect(box.x).toBeCloseTo((page.width - box.width) / 2, 3);
    expect(box.y).toBe(0);
  });
  test("portrait keeps A4 upright with margins", () => {
    const { page, box } = placeOnPage({ width: 4000, height: 3000 }, pageSizes.a4, "portrait", 20);
    expect(page.height).toBeGreaterThan(page.width);
    expect(box.width).toBeCloseTo(page.width - 40, 3);
  });
  test("the photo's own size at 150 dpi", () => {
    const { page, box } = placeOnPage({ width: 1500, height: 3000 }, null, "auto", 0);
    expect(page).toEqual({ width: 720, height: 1440 });
    expect(box).toEqual({ x: 0, y: 0, width: 720, height: 1440 });
  });
});
