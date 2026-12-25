import type { ResourceKind } from "@/lib/db/schema";
import { slugify } from "./slug";
import { yearsLabel } from "./years";

export const resourceKindLabel: Record<ResourceKind, string> = {
  question_paper: "Question paper",
  note: "Note",
  syllabus: "Syllabus",
};

/** Default title for a resource when the admin leaves it empty. */
export function defaultResourceTitle(input: {
  kind: ResourceKind;
  year?: number | null;
  /** Papers only: the oldest year of a range ("2022–2024 Fall regular"). */
  yearFrom?: number | null;
  examLabel?: string | null;
  unitNumber?: number | null;
  unitTitle?: string | null;
}) {
  if (input.kind === "question_paper") {
    const years = yearsLabel({ year: input.year ?? null, yearFrom: input.yearFrom });
    return [years, input.examLabel?.trim()].filter(Boolean).join(" ");
  }
  if (input.kind === "syllabus") return input.year ? `Syllabus (${input.year})` : "Syllabus";
  if (input.unitNumber) {
    const title = input.unitTitle?.trim();
    return title ? `Unit ${input.unitNumber}: ${title}` : `Unit ${input.unitNumber}`;
  }
  return input.unitTitle?.trim() || "Complete notes";
}

/** Slug for a resource, unique within its subject once deduplicated. */
export function resourceSlug(input: {
  kind: ResourceKind;
  title: string;
  year?: number | null;
  yearFrom?: number | null;
  examLabel?: string | null;
  unitNumber?: number | null;
}) {
  if (input.kind === "question_paper") {
    const years = yearsLabel({ year: input.year ?? null, yearFrom: input.yearFrom });
    return slugify([years, input.examLabel].filter(Boolean).join(" ")) || slugify(input.title);
  }
  if (input.kind === "syllabus") return slugify(input.title) || "syllabus";
  if (input.unitNumber) return slugify(`unit ${input.unitNumber} ${input.title.replace(/^unit\s*\d+\s*:?\s*/i, "")}`);
  return slugify(input.title) || "notes";
}

/** Appends -2, -3, … until the slug is not taken. */
export function dedupeSlug(slug: string, taken: Iterable<string>) {
  const used = new Set(taken);
  if (!used.has(slug)) return slug;
  for (let suffix = 2; ; suffix++) {
    const candidate = `${slug}-${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

const KB = 1024;
const MB = KB * 1024;

export function formatFileSize(bytes: number) {
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 10 * MB ? 0 : 1)} MB`;
  if (bytes >= KB) return `${Math.round(bytes / KB)} KB`;
  return `${bytes} B`;
}

/**
 * A paper's or note's label where its subject isn't on screen: "Mathematics I · 2026", or the title as it is when
 * it already names the subject ("Mathematics I model questions").
 */
export function withSubject(subjectName: string, title: string) {
  // A no-break space before the dot: a line can break after it, never start with it.
  return title.toLowerCase().includes(subjectName.toLowerCase()) ? title : `${subjectName}\u00a0· ${title}`;
}
