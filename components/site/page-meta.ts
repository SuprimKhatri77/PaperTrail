import type { Metadata } from "next";

import type { SubjectContext } from "@/components/site/resource-meta";
import { resourceHref, subjectHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";
import type { ResourceKind } from "@/lib/db/schema";
import { termLabel, termSlug } from "@/lib/catalog/terms";

/*
 * Titles, descriptions and canonical URLs for the catalog pages, worded the way students search: the subject and
 * "question paper" first, then the university's short name, the program and the term ("Basic Mathematics question
 * paper 2023 Fall regular · PU BCA Semester 1"). The layout adds " · Hernehoraa".
 */

type Subject = SubjectContext & { slug: string };

const kindWords: Record<ResourceKind, { one: string; it: string }> = {
  question_paper: { one: "question paper", it: "it" },
  note: { one: "notes", it: "them" },
  syllabus: { one: "syllabus", it: "it" },
};

/** "PU BCA Semester 1" or "Class 10": short, for titles. */
export function searchContext(subject: SubjectContext) {
  if (subject.parent === "class" && subject.schoolClass) return subject.schoolClass.name;
  const { university, program } = subject;
  if (!university || !program) return "";
  const term = termLabel(program.termSystem, subject.term ?? 1);
  return `${university.shortName ?? university.name} ${program.shortName ?? program.name} ${term}`;
}

/** "BCA Semester 1 at Pokhara University" or "Class 10": for sentences. */
export function subjectPlace(subject: SubjectContext) {
  if (subject.parent === "class" && subject.schoolClass) return subject.schoolClass.name;
  const { university, program } = subject;
  if (!university || !program) return "";
  const term = termLabel(program.termSystem, subject.term ?? 1);
  return `${program.shortName ?? program.name} ${term} at ${university.name}`;
}

/**
 * The subject's path from its own row, not from the URL: a term typed as "semester-01" opens the same page as
 * "semester-1", and the canonical link names the one the site links to.
 */
export function canonicalSubjectPath(subject: Subject): SubjectPath | null {
  if (subject.parent === "class") {
    return subject.schoolClass ? { kind: "class", schoolClass: subject.schoolClass.slug, subject: subject.slug } : null;
  }
  const { university, program } = subject;
  if (!university || !program || subject.term === null) return null;
  return {
    kind: "program",
    university: university.slug,
    program: program.slug,
    term: termSlug(program.termSystem, subject.term),
    subject: subject.slug,
  };
}

export function subjectMetadata(subject: Subject): Metadata {
  const path = canonicalSubjectPath(subject);
  return {
    title: `${subject.name} question papers and notes · ${searchContext(subject)}`,
    description: `Past question papers and notes for ${subject.name}, ${subjectPlace(subject)}. Read them online or download them, free and without signing up.`,
    alternates: path ? { canonical: subjectHref(path) } : undefined,
  };
}

/** One sentence on what the resource is, for its page and its meta description. */
export function resourceSummary(resource: { kind: ResourceKind; title: string; subject: SubjectContext }) {
  const words = kindWords[resource.kind];
  return `${resource.subject.name} ${words.one}, ${resource.title}, for ${subjectPlace(resource.subject)}. Read ${words.it} here or download ${words.it}.`;
}

export function resourceMetadata(resource: {
  kind: ResourceKind;
  title: string;
  slug: string;
  description: string | null;
  subject: Subject;
}): Metadata {
  const path = canonicalSubjectPath(resource.subject);
  const what = kindWords[resource.kind].one;
  // "Basic Mathematics question paper 2023 Fall regular"; a note's title is its unit, so it follows a comma.
  const name =
    resource.kind === "question_paper"
      ? `${resource.subject.name} ${what} ${resource.title}`
      : `${resource.subject.name} ${what}, ${resource.title}`;
  return {
    title: `${name} · ${searchContext(resource.subject)}`,
    description: resource.description || resourceSummary(resource),
    alternates: path ? { canonical: resourceHref(path, resource.slug) } : undefined,
  };
}
