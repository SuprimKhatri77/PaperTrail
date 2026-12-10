import { expect, test } from "bun:test";

import { bulkDefaultTitle, bulkRowProblem, bulkSaveOrder } from "./bulk-rows";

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

test("only PDFs within the size limit", () => {
  expect(bulkRowProblem({ ...row({ year: "2024" }), file: { type: "image/png", size: 10 } }, "question_paper")).toBe("Not a PDF");
  expect(bulkRowProblem({ ...row({ year: "2024" }), file: { type: "application/pdf", size: 33 * 1024 * 1024 } }, "question_paper")).toBe("Over 32 MB");
});

test("titles follow the single upload's defaults", () => {
  expect(bulkDefaultTitle(row({ year: "2023", examLabel: "Fall regular" }), "question_paper")).toBe("2023 Fall regular");
  expect(bulkDefaultTitle(row({ unitNumber: "3", year: "2023" }), "note")).toBe("Unit 3");
  expect(bulkDefaultTitle(row({}), "note")).toBe("Complete notes");
  expect(bulkDefaultTitle(row({ year: "2022", examLabel: "Back" }), "syllabus")).toBe("Syllabus (2022)");
});

test("saves papers oldest first (each new one goes on top) and notes by unit", () => {
  const papers = [row({ year: "2023" }), row({ year: "2021" }), row({ year: "2023", examLabel: "Back" }), row({ year: "2022" })];
  expect(bulkSaveOrder(papers, "question_paper").map((r) => bulkDefaultTitle(r, "question_paper"))).toEqual([
    "2021",
    "2022",
    "2023 Back",
    "2023",
  ]);
  const notes = [row({ unitNumber: "2" }), row({}), row({ unitNumber: "1" })];
  expect(bulkSaveOrder(notes, "note").map((r) => r.unitNumber)).toEqual(["", "1", "2"]);
});
