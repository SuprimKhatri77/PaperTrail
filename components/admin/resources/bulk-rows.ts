import { defaultResourceTitle } from "@/lib/catalog/resources";
import { uploadLimits } from "@/lib/catalog/schemas";
import type { ResourceKind } from "@/lib/db/schema";

/*
 * The rows of a bulk upload: one PDF each, with the details typed (or
 * guessed from the file name) as strings, straight from the inputs.
 */

export type BulkFields = { year: string; examLabel: string; unitNumber: string; title: string };

const numberOf = (value: string) => (value.trim() === "" ? null : Number(value));

/** The title a row gets when its title is left empty. */
export function bulkDefaultTitle(row: BulkFields, kind: ResourceKind) {
  return defaultResourceTitle({
    kind,
    year: numberOf(row.year),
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
  const year = numberOf(row.year);
  const validYear = year !== null && Number.isInteger(year) && year >= 1950 && year <= currentYear + 1;
  if (kind === "question_paper" && !validYear) return year === null ? "Year needed" : "Check the year";
  if (kind === "syllabus" && year !== null && !validYear) return "Check the year";
  const unit = numberOf(row.unitNumber);
  if (kind === "note" && unit !== null && !(Number.isInteger(unit) && unit >= 1 && unit <= 99))
    return "Unit is 1 to 99";
  return null;
}
