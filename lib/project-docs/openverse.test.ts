import { describe, expect, test } from "bun:test";

import { creditOf, isOpenverseUrl, type OpenversePicture, parseResults, pictureFile } from "./openverse";

const picture = (change: Partial<OpenversePicture> = {}): OpenversePicture => ({
  id: "a1",
  title: "Water Filter",
  thumbnail: "https://api.openverse.org/v1/images/a1/thumb/",
  creator: "HomeSpot HQ",
  license: "by",
  license_version: "2.0",
  ...change,
});

describe("creditOf", () => {
  test("names the work, its creator and the licence", () => {
    expect(creditOf(picture())).toBe("\u201CWater Filter\u201D by HomeSpot HQ, CC BY 2.0");
    expect(creditOf(picture({ license: "by-sa", license_version: "4.0" }))).toContain("CC BY-SA 4.0");
  });

  test("calls public domain marks public domain", () => {
    expect(creditOf(picture({ license: "cc0", license_version: "1.0" }))).toBe(
      "\u201CWater Filter\u201D by HomeSpot HQ, public domain",
    );
    expect(creditOf(picture({ license: "pdm" }))).toEndWith("public domain");
  });

  test("copes with a missing creator, title or version", () => {
    expect(creditOf(picture({ creator: null, title: " ", license_version: null }))).toBe("Picture, CC BY");
  });
});

describe("parseResults", () => {
  test("drops mature results and the ones that don't parse", () => {
    const results = parseResults({
      results: [
        picture(),
        { ...picture({ id: "b2" }), mature: true },
        { nope: 1 },
        { ...picture({ id: "c3" }), mature: false },
      ],
    });
    expect(results.map((each) => each.id)).toEqual(["a1", "c3"]);
  });

  test("keeps only the fields it needs and throws on a reply with no results list", () => {
    expect(parseResults({ results: [{ ...picture(), url: "https://x", extra: 1 }] })[0]).not.toHaveProperty("extra");
    expect(() => parseResults({ detail: "x" })).toThrow();
  });
});

describe("pictureFile", () => {
  test("refuses a thumbnail that isn't on Openverse", async () => {
    expect(isOpenverseUrl("https://api.openverse.org.evil.com/x")).toBe(false);
    expect(isOpenverseUrl("http://api.openverse.org/x")).toBe(false);
    await expect(pictureFile(picture({ thumbnail: "https://example.com/a.jpg" }))).rejects.toThrow();
  });
});
