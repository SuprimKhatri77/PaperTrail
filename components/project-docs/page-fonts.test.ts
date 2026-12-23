import { expect, test } from "bun:test";

import { documentCss } from "@/lib/project-docs/html";

import { pageFontFamilies } from "./page-fonts";

const tinos = (name: string) => (name === "--font-tinos" ? ' "Tinos", "Tinos Fallback"' : "");

test("the pages' families are the ones their css names, with next/font's variable read", () => {
  const families = pageFontFamilies(documentCss("report", "pu"), tinos);
  expect([...families].sort()).toEqual(["Times", "Times New Roman", "Tinos", "Tinos Fallback", "serif"]);
});

test("an unset variable gives its fallback; quotes don't count", () => {
  expect([...pageFontFamilies(`p { font-family: 'A B', var(--x, "C"); }`, () => "")]).toEqual(["A B", "C"]);
  expect([...pageFontFamilies("p { font-family: var(--x) }", () => "")]).toEqual([]);
});

test("Excalidraw's families aren't the pages'", () => {
  const families = pageFontFamilies(documentCss("proposal", "pu"), tinos);
  for (const family of ["Excalifont", "Xiaolai", "Liberation Sans", "Virgil", "Nunito"])
    expect(families.has(family)).toBe(false);
});
