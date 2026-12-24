import { defaultResourceTitle } from "@/lib/catalog/resources";
import { uploadLimits } from "@/lib/catalog/upload-limits";
import { parseYears } from "@/lib/catalog/years";
import type { ResourceKind } from "@/lib/db/schema";

/*
 * The rows of a bulk upload: one PDF each, with the details typed (or
 * guessed from the file name) as strings, straight from the inputs.
 */

export type BulkFields = { year: string; examLabel: string; unitNumber: string; title: string };

const numberOf = (value: string) => (value.trim() === "" ? null : Number(value));

/** The title a row gets when its title is left empty. */
export function bulkDefaultTitle(row: BulkFields, kind: ResourceKind) {
  const years = kind === "question_paper" ? parseYears(row.year) : null;
  return defaultResourceTitle({
    kind,
    year: years ? years.year : numberOf(row.year),
    yearFrom: years?.yearFrom,
    examLabel: kind === "question_paper" ? row.examLabel : null,
    unitNumber: kind === "note" ? numberOf(row.unitNumber) : null,
  });
}

/** What stops a row from saving, checked before anything uploads (the server checks again). */
export function bulkRowProblem(
  row: BulkFields & { file: { type: string; size: number } },
  kind: ResourceKind,
  currentYear = new Date().getFullYear(),
) {
  if (row.file.type !== "application/pdf") return "Not a PDF";
  if (row.file.size > uploadLimits.pdfMaxBytes) return "Over 32 MB";
  const inRange = (year: number | null) =>
    year !== null && Number.isInteger(year) && year >= 1950 && year <= currentYear + 1;
  if (kind === "question_paper") {
    // One year, or a range ("2022-2024") for a PDF with papers from several.
    if (row.year.trim() === "") return "Year needed";
    const years = parseYears(row.year);
    if (!years || !inRange(years.year) || (years.yearFrom !== null && !inRange(years.yearFrom)))
      return "Check the year";
  }
  const year = numberOf(row.year);
  if (kind === "syllabus" && year !== null && !inRange(year)) return "Check the year";
  const unit = numberOf(row.unitNumber);
  if (kind === "note" && unit !== null && !(Number.isInteger(unit) && unit >= 1 && unit <= 99))
    return "Unit is 1 to 99";
  return null;
}
