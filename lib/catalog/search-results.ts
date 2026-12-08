import { resourceHref, subjectHref } from "./paths";
import type { SearchResults } from "./search";
import { termLabel } from "./terms";

type Parents = SearchResults["subjects"][number];

/** "BCA · Semester 1 · Pokhara University" or "Class 10". */
export function searchContext(row: Pick<Parents, "program" | "university" | "schoolClass" | "subject">) {
  if (row.schoolClass) return row.schoolClass.name;
  if (!row.program || !row.university) return "";
  return [
    row.program.shortName ?? row.program.name,
    row.subject.term ? termLabel(row.program.termSystem, row.subject.term) : null,
    row.university.shortName ?? row.university.name,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Search results flattened for the client: labels and URLs, no internals. */
export function toSearchHits(results: SearchResults) {
  return {
    query: results.query,
    subjects: results.subjects.map((row) => ({
      id: row.id,
      name: row.subject.name,
      code: row.subject.code,
      context: searchContext(row),
      paperCount: row.paperCount,
      noteCount: row.noteCount,
      href: subjectHref(row.path) as string,
    })),
    resources: results.resources.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      subject: row.subject.name,
      context: searchContext(row),
      href: resourceHref(row.path, row.slug) as string,
    })),
  };
}

export type SearchHits = ReturnType<typeof toSearchHits>;
