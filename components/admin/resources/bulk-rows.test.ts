import { expect, test } from "bun:test";

import { bulkDefaultTitle, bulkRowProblem } from "./bulk-rows";

const pdf = { type: "application/pdf", size: 1000 };
const row = (fields: Partial<{ year: string; examLabel: string; unitNumber: string; title: string }>) => ({
  year: "",
  examLabel: "",
  unitNumber: "",
  title: "",
  file: pdf,
  ...fields,
});

test("a paper needs a year it can save; notes and syllabi don't", () => {
  expect(bulkRowProblem(row({}), "question_paper", 2026)).toBe("Year needed");
  expect(bulkRowProblem(row({ year: "2080" }), "question_paper", 2026)).toBe("Check the year");
  expect(bulkRowProblem(row({ year: "2027" }), "question_paper", 2026)).toBe(null);
  expect(bulkRowProblem(row({}), "syllabus", 2026)).toBe(null);
  expect(bulkRowProblem(row({ year: "1900" }), "syllabus", 2026)).toBe("Check the year");
  expect(bulkRowProblem(row({}), "note", 2026)).toBe(null);
  expect(bulkRowProblem(row({ unitNumber: "100" }), "note", 2026)).toBe("Unit is 1 to 99");
});

test("a paper's year can be a range, each end a year it can save", () => {
  expect(bulkRowProblem(row({ year: "2022-2024" }), "question_paper", 2026)).toBe(null);
  expect(bulkRowProblem(row({ year: "2022-24" }), "question_paper", 2026)).toBe(null);
  expect(bulkRowProblem(row({ year: "2022-2030" }), "question_paper", 2026)).toBe("Check the year");
  expect(bulkRowProblem(row({ year: "1900-2024" }), "question_paper", 2026)).toBe("Check the year");
  expect(bulkRowProblem(row({ year: "2022 and 2024" }), "question_paper", 2026)).toBe("Check the year");
  expect(bulkDefaultTitle(row({ year: "2022-2024", examLabel: "Fall" }), "question_paper")).toBe("2022–2024 Fall");
});

test("only PDFs within the size limit", () => {
  expect(bulkRowProblem({ ...row({ year: "2024" }), file: { type: "image/png", size: 10 } }, "question_paper")).toBe(
    "Not a PDF",
  );
  expect(
    bulkRowProblem(
      { ...row({ year: "2024" }), file: { type: "application/pdf", size: 33 * 1024 * 1024 } },
      "question_paper",
    ),
  ).toBe("Over 20 MB");
});

test("titles follow the single upload's defaults", () => {
  expect(bulkDefaultTitle(row({ year: "2023", examLabel: "Fall regular" }), "question_paper")).toBe(
    "2023 Fall regular",
  );
  expect(bulkDefaultTitle(row({ unitNumber: "3", year: "2023" }), "note")).toBe("Unit 3");
  expect(bulkDefaultTitle(row({}), "note")).toBe("Complete notes");
  expect(bulkDefaultTitle(row({ year: "2022", examLabel: "Back" }), "syllabus")).toBe("Syllabus (2022)");
});
