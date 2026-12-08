import type { Crumb } from "@/components/ui/breadcrumbs";
import {
  classesHref,
  classHref,
  programHref,
  subjectHref,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import type { getSubject, SubjectPath } from "@/lib/catalog/queries";
import { formatFileSize } from "@/lib/catalog/resources";
import { termLabel } from "@/lib/catalog/terms";

export type SubjectData = NonNullable<Awaited<ReturnType<typeof getSubject>>>;
export type SubjectContext = Pick<SubjectData, "name" | "parent" | "term"> &
  Partial<Pick<Extract<SubjectData, { parent: "program" }>, "program" | "university">> &
  Partial<Pick<Extract<SubjectData, { parent: "class" }>, "schoolClass">>;
type FileInfo = {
  kind: "pdf" | "image";
  sizeBytes: number | null;
  pageCount: number | null;
};

/** Breadcrumbs from the top of the site down to the subject (linked when `link`). */
export function subjectCrumbs(subject: SubjectContext, path: SubjectPath, link: boolean): Crumb[] {
  const last: Crumb = { label: subject.name, href: link ? subjectHref(path) : undefined };
  if (subject.parent === "class" && subject.schoolClass) {
    return [
      { label: "School", href: classesHref },
      { label: subject.schoolClass.name, href: classHref(subject.schoolClass.slug) },
      last,
    ];
  }
  const { university, program } = subject;
  if (!university || !program) return [last];
  const term = subject.term ?? 1;
  return [
    { label: "Universities", href: universitiesHref },
    { label: university.name, href: universityHref(university.slug) },
    { label: program.shortName ?? program.name, href: programHref(university.slug, program.slug) },
    {
      label: termLabel(program.termSystem, term),
      href: termHref(university.slug, program.slug, program.termSystem, term),
    },
    last,
  ];
}

/** "BCA Semester 1 · Pokhara University" or "Class 10". */
export function subjectContextLabel(subject: SubjectContext) {
  if (subject.parent === "class" && subject.schoolClass) return subject.schoolClass.name;
  const { university, program } = subject;
  if (!university || !program) return "";
  const program_ = program.shortName ?? program.name;
  return `${program_} ${termLabel(program.termSystem, subject.term ?? 1)} · ${university.name}`;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "PDF · 1.2 MB" or "12 pages". */
export function filesSummary(files: FileInfo[]) {
  const first = files[0];
  if (!first) return "No files";
  if (first.kind === "pdf") {
    return ["PDF", first.sizeBytes ? formatFileSize(first.sizeBytes) : null]
      .filter(Boolean)
      .join(" · ");
  }
  return plural(files.length, "page");
}

export function formatDate(date: Date | string | null) {
  if (!date) return null;
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
