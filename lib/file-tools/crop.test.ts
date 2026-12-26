import { describe, expect, test } from "bun:test";

import { fitAspect, MIN_CROP, moveCrop, resizeCrop, toSourceRect, turnedSize } from "./crop";

const bounds = { width: 1000, height: 500 };

describe("fitAspect", () => {
  test("the largest box of a shape, centred", () => {
    expect(fitAspect(bounds, 1)).toEqual({ x: 250, y: 0, width: 500, height: 500 });
    expect(fitAspect(bounds, 4)).toEqual({ x: 0, y: 125, width: 1000, height: 250 });
  });
  test("free takes the whole picture, or a share of it", () => {
    expect(fitAspect(bounds, null)).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(fitAspect(bounds, null, 0.5)).toEqual({ x: 250, y: 125, width: 500, height: 250 });
  });
});

describe("moveCrop", () => {
  test("stays inside", () => {
    const start = { x: 100, y: 100, width: 200, height: 200 };
    expect(moveCrop(start, -500, 1000, bounds)).toEqual({ x: 0, y: 300, width: 200, height: 200 });
  });
});

describe("resizeCrop", () => {
  const start = { x: 100, y: 100, width: 200, height: 200 };
  test("free corner moves only its corner", () => {
    expect(resizeCrop(start, "se", 50, 30, bounds, null)).toEqual({ x: 100, y: 100, width: 250, height: 230 });
    expect(resizeCrop(start, "nw", -50, -150, bounds, null)).toEqual({ x: 50, y: 0, width: 250, height: 300 });
  });
  test("never smaller than the minimum", () => {
    const small = resizeCrop(start, "e", -1000, 0, bounds, null);
    expect(small.width).toBe(MIN_CROP);
    expect(small.x).toBe(100);
  });
  test("a fixed shape keeps its ratio from a corner and stays inside", () => {
    const grown = resizeCrop(start, "se", 1000, 0, bounds, 1);
    expect(grown.width).toBe(grown.height);
    expect(grown.y + grown.height).toBeLessThanOrEqual(500);
    expect(grown).toEqual({ x: 100, y: 100, width: 400, height: 400 });
  });
  test("a fixed shape from an edge grows about the middle", () => {
    const wide = resizeCrop(start, "e", 100, 0, bounds, 2);
    expect(wide.width / wide.height).toBeCloseTo(2);
    expect(wide.y + wide.height / 2).toBeCloseTo(200);
    expect(wide.x).toBe(100);
  });
});

describe("turning", () => {
  const size = { width: 400, height: 300 };
  test("turnedSize", () => expect(turnedSize(size, 90)).toEqual({ width: 300, height: 400 }));
  test("a box on the turned picture maps back to the original's pixels", () => {
    // The whole turned picture is the whole original, whichever way.
    for (const turn of [0, 90, 180, 270] as const) {
      const turned = turnedSize(size, turn);
      expect(toSourceRect({ x: 0, y: 0, ...turned }, turn, size)).toEqual({ x: 0, y: 0, width: 400, height: 300 });
    }
    // After a right turn the top-left of the view is the original's bottom-left.
    expect(toSourceRect({ x: 0, y: 0, width: 100, height: 50 }, 90, size)).toEqual({
      x: 0,
      y: 200,
      width: 50,
      height: 100,
    });
    expect(toSourceRect({ x: 0, y: 0, width: 100, height: 50 }, 180, size)).toEqual({
      x: 300,
      y: 250,
      width: 100,
      height: 50,
    });
    expect(toSourceRect({ x: 0, y: 0, width: 100, height: 50 }, 270, size)).toEqual({
      x: 350,
      y: 0,
      width: 50,
      height: 100,
    });
  });
});
