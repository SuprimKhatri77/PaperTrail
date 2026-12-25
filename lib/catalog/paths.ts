import type { Route } from "next";

import type { TermSystem } from "@/lib/db/schema";
import type { SubjectPath } from "./queries";
import { termSlug } from "./terms";

/*
 * Public URL scheme
 *
 *   /universities                                   all universities
 *   /u/<university>                                 programs of a university
 *   /u/<university>/<program>                       terms → subjects
 *   /u/<university>/<program>/<term>                one term's subjects (semester-1, year-2)
 *   /u/<university>/<program>/<term>/<subject>      papers and notes
 *   …/<subject>/<resource>                          one paper or note (viewer)
 *
 *   /classes                                        all school classes
 *   /class/<class>                                  subjects of a class
 *   /class/<class>/<subject>[/<resource>]
 */

export const universitiesHref = "/universities" as Route;
export const classesHref = "/classes" as Route;

export function universityHref(university: string) {
  return `/u/${university}` as Route;
}

export function programHref(university: string, program: string) {
  return `/u/${university}/${program}` as Route;
}

export function termHref(university: string, program: string, system: TermSystem, term: number) {
  return `/u/${university}/${program}/${termSlug(system, term)}` as Route;
}

export function classHref(schoolClass: string) {
  return `/class/${schoolClass}` as Route;
}

export function subjectHref(path: SubjectPath) {
  if (path.kind === "class") return `/class/${path.schoolClass}/${path.subject}` as Route;
  return `/u/${path.university}/${path.program}/${path.term}/${path.subject}` as Route;
}

/** A subject's questions page: its most repeated questions and practice ones, as a page of their own. */
export function questionsHref(path: SubjectPath) {
  return `${subjectHref(path)}/questions` as Route;
}

export function resourceHref(path: SubjectPath, resource: string) {
  return `${subjectHref(path)}/${resource}` as Route;
}

/**
 * The subject path of a row that joins subject → program → university or
 * subject → school class (e.g. listRecentResources). Null when the joins
 * found neither parent.
 */
export function subjectPathOf(row: {
  subject: { slug: string; term: number | null };
  program: { slug: string; termSystem: TermSystem } | null;
  university: { slug: string } | null;
  schoolClass: { slug: string } | null;
}): SubjectPath | null {
  if (row.program && row.university && row.subject.term !== null) {
    return {
      kind: "program",
      university: row.university.slug,
      program: row.program.slug,
      term: termSlug(row.program.termSystem, row.subject.term),
      subject: row.subject.slug,
    };
  }
  if (row.schoolClass) {
    return { kind: "class", schoolClass: row.schoolClass.slug, subject: row.subject.slug };
  }
  return null;
}
