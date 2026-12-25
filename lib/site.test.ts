import { describe, expect, test } from "bun:test";

import { isProductionSite } from "./site";

describe("isProductionSite", () => {
  test("only the live address counts", () => {
    expect(isProductionSite("https://www.hernehoraa.com")).toBe(true);
    expect(isProductionSite("https://www.hernehoraa.com/papers")).toBe(true);
    // Staging, a preview, the bare domain (it redirects to www) and local runs are kept out of search.
    expect(isProductionSite("https://staging.hernehoraa.com")).toBe(false);
    expect(isProductionSite("https://hernehoraa-git-staging-suprim777.vercel.app")).toBe(false);
    expect(isProductionSite("https://hernehoraa.com")).toBe(false);
    expect(isProductionSite("http://localhost:3010")).toBe(false);
  });
});
