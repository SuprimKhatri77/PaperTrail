import { describe, expect, test } from "bun:test";

import { coveredYears, missingPaperYears } from "./missing-years";

const papers = (...years: (number | [number, number])[]) =>
  years.map((year) => (Array.isArray(year) ? { yearFrom: year[0], year: year[1] } : { year }));

describe("missingPaperYears", () => {
  test("gaps between the first paper and last year, newest first", () => {
    expect(missingPaperYears(papers(2025, 2022, 2020), 2026)).toEqual([2024, 2023, 2021]);
  });

  test("runs up to last year, not this year", () => {
    expect(missingPaperYears(papers(2022), 2026)).toEqual([2025, 2024, 2023]);
    expect(missingPaperYears(papers(2025), 2026)).toEqual([]);
  });

  test("a paper from this year counts, and asks for nothing more", () => {
    expect(missingPaperYears(papers(2026, 2024), 2026)).toEqual([2025]);
  });

  test("a range covers each of its years", () => {
    expect(missingPaperYears(papers([2021, 2023], 2025), 2026)).toEqual([2024]);
  });

  test("looks back at most ten years", () => {
    expect(missingPaperYears(papers(2001), 2026)).toEqual([2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016]);
  });

  test("no papers yet: the last three years", () => {
    expect(missingPaperYears([], 2026)).toEqual([2025, 2024, 2023]);
    expect(missingPaperYears([{ year: null }], 2026)).toEqual([2025, 2024, 2023]);
  });

  test("duplicates and unordered input don't matter", () => {
    expect(missingPaperYears(papers(2020, 2025, 2020, 2023), 2026)).toEqual([2024, 2022, 2021]);
  });
});

describe("coveredYears", () => {
  test("ignores a backwards range", () => {
    expect([...coveredYears([{ year: 2022, yearFrom: 2024 }])]).toEqual([2022]);
  });
});
