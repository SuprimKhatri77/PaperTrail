import { describe, expect, test } from "bun:test";

import { figureSize, resizedPercent } from "./images";

describe("resizedPercent", () => {
  test("scales the starting percent with the width", () => {
    expect(resizedPercent(70, 400, 400)).toBe(70);
    expect(resizedPercent(60, 400, 200)).toBe(30);
    expect(resizedPercent(50, 300, 400)).toBe(67);
  });

  test("stays within 20 to 100", () => {
    expect(resizedPercent(60, 400, 10)).toBe(20);
    expect(resizedPercent(60, 400, -50)).toBe(20);
    expect(resizedPercent(60, 400, 4000)).toBe(100);
  });

  test("keeps the percent when there is no width to scale from", () => {
    expect(resizedPercent(40, 0, 300)).toBe(40);
  });

  test("a figure held back by the height cap doesn't jump when the drag starts", () => {
    const shown = figureSize({ width: 100, height: 400 }, 100, 5.77);
    expect(shown.height).toBe(720);
    expect(resizedPercent(100, shown.width, shown.width)).toBe(100);
  });
});
