import { describe, expect, test } from "bun:test";

import {
  assertScreenshotKey,
  isScreenshotPage,
  screenshotBudget,
  screenshotKey,
  screenshotPagesFromSitemap,
} from "./og-screenshots";
import { buildSitemap } from "./sitemap-urls";

describe("screenshotKey", () => {
  test("names one fixed key per page under og/", () => {
    expect(screenshotKey("/")).toBe("og/index.png");
    expect(screenshotKey("/pricing")).toBe("og/pricing.png");
    expect(screenshotKey("/tools/slides")).toBe("og/tools/slides.png");
    expect(screenshotKey("/u/pu/bca")).toBe("og/u/pu/bca.png");
    expect(screenshotKey("/u/pu/bca/semester-1/basic-mathematics")).toBe(
      "og/u/pu/bca/semester-1/basic-mathematics.png",
    );
    expect(screenshotKey("/class/class-10/science")).toBe("og/class/class-10/science.png");
  });

  test("ignores a trailing slash, a query and a hash", () => {
    expect(screenshotKey("/u/pu/")).toBe("og/u/pu.png");
    expect(screenshotKey("/pricing?x=1#top")).toBe("og/pricing.png");
  });

  test("refuses a path that isn't plain slugs", () => {
    for (const path of ["/u/../papers", "/u/pu/%2e%2e", "/u//bca", "/U/PU", "relative"]) {
      expect(() => screenshotKey(path)).toThrow(/Not a page path/);
    }
  });
});

describe("assertScreenshotKey", () => {
  test("lets og/ keys through", () => {
    expect(assertScreenshotKey("og/index.png")).toBe("og/index.png");
    expect(assertScreenshotKey("og/u/pu/bca.png")).toBe("og/u/pu/bca.png");
  });

  test("throws for any key outside og/, or one that climbs out of it", () => {
    for (const key of [
      "",
      "og",
      "og/",
      "og//x.png",
      "og/../pu/bca/x.pdf",
      "og/./x.png",
      "pu/bca/x.pdf",
      "/og/x.png",
      "ogx/a.png",
      "uploads/a",
    ]) {
      expect(() => assertScreenshotKey(key)).toThrow(/Refusing to touch/);
    }
  });
});

describe("which pages get a screenshot", () => {
  test("the main pages and catalog pages down to a subject, not papers or other pages", () => {
    for (const path of [
      "/",
      "/proposal-report",
      "/slides",
      "/tools/slides",
      "/tools",
      "/tools/merge-pdf",
      "/pricing",
      "/universities",
      "/classes",
      "/papers",
    ]) {
      expect(isScreenshotPage(path)).toBe(true);
    }
    expect(isScreenshotPage("/u/pu")).toBe(true);
    expect(isScreenshotPage("/u/pu/bca")).toBe(true);
    expect(isScreenshotPage("/u/pu/bca/semester-1")).toBe(true);
    expect(isScreenshotPage("/u/pu/bca/semester-1/basic-mathematics")).toBe(true);
    expect(isScreenshotPage("/class/class-10")).toBe(true);
    expect(isScreenshotPage("/class/class-10/science")).toBe(true);

    expect(isScreenshotPage("/u/pu/bca/semester-1/basic-mathematics/2023-fall")).toBe(false);
    expect(isScreenshotPage("/class/class-10/science/2080-model")).toBe(false);
    for (const path of ["/u", "/class", "/privacy", "/terms", "/takedown", "/tools/project-docs", "/search"]) {
      expect(isScreenshotPage(path)).toBe(false);
    }
  });

  test("reads them from the sitemap the site builds, dropping papers and notes (and empty terms, not in it)", () => {
    const program = { slug: "bca", termSystem: "semester" as const, termCount: 2 };
    const university = { slug: "pu" };
    const updatedAt = new Date("2026-01-01");
    const entries = {
      universities: [{ slug: "pu", updatedAt }],
      programs: [{ program, university, updatedAt }],
      classes: [{ slug: "class-10", updatedAt }],
      subjects: [
        {
          subject: { slug: "maths", term: 1 },
          program,
          university,
          schoolClass: null,
          updatedAt,
          repeatedQuestions: 0,
          questionsUpdatedAt: null,
        },
        {
          subject: { slug: "science", term: null },
          program: null,
          university: null,
          schoolClass: { slug: "class-10" },
          updatedAt,
          repeatedQuestions: 0,
          questionsUpdatedAt: null,
        },
      ],
      resources: [
        {
          slug: "2023-fall",
          kind: "question_paper" as const,
          subject: { slug: "maths", term: 1 },
          program,
          university,
          schoolClass: null,
          updatedAt,
        },
        {
          slug: "2080",
          kind: "question_paper" as const,
          subject: { slug: "science", term: null },
          program: null,
          university: null,
          schoolClass: { slug: "class-10" },
          updatedAt,
        },
      ],
    };
    const xml = `<?xml version="1.0"?><urlset>${buildSitemap(entries)
      .map((entry) => `<url><loc>${entry.url}</loc></url>`)
      .join("")}</urlset>`;

    expect(screenshotPagesFromSitemap(xml).toSorted()).toEqual(
      [
        "/",
        "/universities",
        "/classes",
        "/papers",
        "/proposal-report",
        "/slides",
        "/tools/slides",
        "/tools",
        "/tools/compress-image",
        "/tools/resize-image",
        "/tools/crop-image",
        "/tools/convert-image",
        "/tools/image-to-pdf",
        "/tools/merge-pdf",
        "/tools/merge-images",
        "/tools/compress-pdf",
        "/pricing",
        "/u/pu",
        "/u/pu/bca",
        "/u/pu/bca/semester-1",
        "/class/class-10",
        "/u/pu/bca/semester-1/maths",
        "/class/class-10/science",
      ].toSorted(),
    );
  });
});

describe("screenshotBudget", () => {
  test("takes files until the next one would pass the limit, then refuses", () => {
    const budget = screenshotBudget(1_000);
    expect(budget.take(400)).toBe(true);
    expect(budget.take(600)).toBe(true);
    expect(budget.take(1)).toBe(false);
    expect(budget.used).toBe(1_000);
  });

  test("a refused file isn't counted, so a smaller one can still fit", () => {
    const budget = screenshotBudget(1_000);
    expect(budget.take(900)).toBe(true);
    expect(budget.take(200)).toBe(false);
    expect(budget.take(100)).toBe(true);
    expect(budget.used).toBe(1_000);
  });
});
