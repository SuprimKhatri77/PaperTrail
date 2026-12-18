import { expect, test } from "bun:test";

import { parseYears, yearsLabel, yearsText } from "./years";

test("reads one year, or a range in the ways it gets typed", () => {
  expect(parseYears(" 2024 ")).toEqual({ year: 2024, yearFrom: null });
  for (const text of [
    "2022-2024",
    "2022 – 2024",
    "2022—2024",
    "2022 to 2024",
    "2022 TO 2024",
    "2022-24",
    "2024-2022",
  ]) {
    expect(parseYears(text)).toEqual({ year: 2024, yearFrom: 2022 });
  }
  expect(parseYears("1999-01")).toEqual({ year: 2001, yearFrom: 1999 });
  // The same year twice is one year.
  expect(parseYears("2024-2024")).toEqual({ year: 2024, yearFrom: null });
});

test("anything else is not a year", () => {
  for (const text of ["", "24", "20245", "2022-2", "2022,2024", "2022 and 2024", "Fall 2024"]) {
    expect(parseYears(text)).toBe(null);
  }
});

test("shows a range with an en dash, and types it with a hyphen", () => {
  expect(yearsLabel({ year: 2024, yearFrom: 2022 })).toBe("2022–2024");
  expect(yearsLabel({ year: 2024 })).toBe("2024");
  expect(yearsLabel({ year: null, yearFrom: null })).toBe("");
  expect(yearsText({ year: 2024, yearFrom: 2022 })).toBe("2022-2024");
});
