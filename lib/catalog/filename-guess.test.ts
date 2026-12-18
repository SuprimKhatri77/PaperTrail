import { expect, test } from "bun:test";

import { guessFromFilename } from "./filename-guess";

const guess = (name: string) => guessFromFilename(name, 2026);

test("reads the year and the exam from a paper's file name", () => {
  expect(guess("BIT 2023 Fall regular.pdf")).toEqual({
    year: 2023,
    yearFrom: null,
    examLabel: "Fall regular",
    unitNumber: null,
  });
  expect(guess("bit_2022-spring_back.PDF")).toEqual({
    year: 2022,
    yearFrom: null,
    examLabel: "Spring back",
    unitNumber: null,
  });
  expect(guess("2019.pdf")).toEqual({ year: 2019, yearFrom: null, examLabel: null, unitNumber: null });
});

test("names a sitting on its own when there is no season", () => {
  expect(guess("model-question-2024.pdf").examLabel).toBe("Model question");
  expect(guess("Pre board 2025.pdf").examLabel).toBe("Pre-board");
  expect(guess("2021 makeup.pdf").examLabel).toBe("Makeup");
  expect(guess("Fall2020.pdf")).toEqual({ year: 2020, yearFrom: null, examLabel: "Fall", unitNumber: null });
});

test("skips numbers that aren't an exam year it can save", () => {
  // Bikram Sambat years, course codes, phone-like runs, next year + 2.
  expect(guess("2080 Chaitra.pdf").year).toBe(null);
  expect(guess("CSC 1023 2021.pdf").year).toBe(2021);
  expect(guess("scan 20231105.pdf").year).toBe(null);
  expect(guess("2028 regular.pdf").year).toBe(null);
  expect(guess("2027 regular.pdf").year).toBe(2027);
});

test("reads a range of years, for a PDF with papers from several", () => {
  expect(guess("BCA_2022-2024 Fall.pdf")).toEqual({ year: 2024, yearFrom: 2022, examLabel: "Fall", unitNumber: null });
  expect(guess("papers 2020 to 2023.pdf")).toMatchObject({ year: 2023, yearFrom: 2020 });
  expect(guess("2021_2019.pdf")).toMatchObject({ year: 2021, yearFrom: 2019 });
  expect(guess("DL 2023-26.pdf")).toMatchObject({ year: 2026, yearFrom: 2023 });
  // A date, a BS year beside an AD one, or a year past next year: one year, no range.
  expect(guess("scan 2023-12-05.pdf")).toMatchObject({ year: 2023, yearFrom: null });
  expect(guess("2080 2023 Chaitra.pdf")).toMatchObject({ year: 2023, yearFrom: null });
  expect(guess("2024-2030.pdf")).toMatchObject({ year: 2024, yearFrom: null });
});

test("reads a note's unit", () => {
  expect(guess("Unit 3 notes.pdf").unitNumber).toBe(3);
  expect(guess("unit-12_sorting.pdf").unitNumber).toBe(12);
  expect(guess("ch2.pdf").unitNumber).toBe(2);
  expect(guess("U4 trees.pdf").unitNumber).toBe(4);
  expect(guess("chemistry 2.pdf").unitNumber).toBe(null);
  expect(guess("unit 0.pdf").unitNumber).toBe(null);
});
