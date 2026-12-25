import type { Metadata } from "next";

import { filesSummary, plural, type SubjectContext } from "@/components/site/resource-meta";
import type { ShareCard } from "@/components/site/share-image";
import { resourceHref, subjectHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";
import { resourceKindLabel } from "@/lib/catalog/resources";
import type { ResourceKind } from "@/lib/db/schema";
import { termLabel, termSlug } from "@/lib/catalog/terms";
import { site } from "@/lib/site";

/*
 * Titles, descriptions and canonical URLs for the catalog pages, worded the way students search: the subject and
 * "old questions" (what students in Nepal type, more than "question papers") or "question paper" plus its exam
 * first, then the university's short name, the program and the term ("Basic Mathematics old questions and notes ·
 * PU BCA Semester 1", "Basic Mathematics question paper 2023 Fall regular · PU BCA Semester 1"). Descriptions say
 * "past papers" once too. The layout adds " · Hernehoraa".
 */

type Subject = SubjectContext & { slug: string };

/** The root layout's Open Graph fields. A page that sets `openGraph` replaces the layout's whole object, so it spreads these. */
export const siteOpenGraph = { type: "website", siteName: site.name, locale: "en_US" } as const;

/** The site-wide share card (app/opengraph-image.tsx), for a page without one of its own. */
// Its size is shareImageSize (share-image.tsx), written out so page metadata doesn't load next/og.
const siteShareImage = { url: "/opengraph-image", width: 1200, height: 630, alt: site.name };

/**
 * The canonical link and the share card's link (og:url) for a page. Without its own og:url a page shares the
 * layout's "/", and Facebook and Messenger then show the home page's card for every link. Setting openGraph replaces
 * the layout's, image included, so a page gets the site's card, unless it has its own (`ownCard`: an
 * opengraph-image file in its segment, which the page's image would replace).
 */
export function pageUrls(
  path: string | null,
  { ownCard = false }: { ownCard?: boolean } = {},
): Pick<Metadata, "alternates" | "openGraph"> {
  if (!path) return {};
  return {
    alternates: { canonical: path },
    openGraph: { ...siteOpenGraph, url: path, ...(ownCard ? {} : { images: [siteShareImage] }) },
  };
}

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

/**
 * A university, program, term or class with no published paper or note yet is kept out of search (noindex, follow)
 * and out of the sitemap (lib/seo/sitemap-urls.ts), as an empty subject is: a page that only says "No papers yet"
 * reads as thin to search engines. Its links are still followed, and it comes back with its first paper.
 */
export function placeRobots(counts: { papers: number; notes: number } | undefined): Metadata["robots"] {
  return (counts?.papers ?? 0) + (counts?.notes ?? 0) === 0 ? { index: false, follow: true } : undefined;
}

export function subjectMetadata(
  subject: Subject & { papers: unknown[]; notes: unknown[]; syllabi: unknown[] },
): Metadata {
  const path = canonicalSubjectPath(subject);
  const empty = subject.papers.length + subject.notes.length + subject.syllabi.length === 0;
  return {
    title: `${subject.name} old questions and notes · ${searchContext(subject)}`,
    description: `Old questions (past papers) and notes for ${subject.name}, ${subjectPlace(subject)}. Read them online or download them, free and without signing up.`,
    ...pageUrls(path && subjectHref(path), { ownCard: true }),
    // Nothing published yet: a page search engines would count as thin. Its links are still followed, and it's
    // indexed (and back in the sitemap) once something is published.
    robots: empty ? { index: false, follow: true } : undefined,
  };
}

/** The subject page's share image: its name, where it belongs and what it holds. */
export function subjectCard(subject: SubjectContext & { papers: unknown[]; notes: unknown[] }): ShareCard {
  return {
    eyebrow: "Question papers and notes",
    title: subject.name,
    context: subjectPlace(subject),
    facts: [plural(subject.papers.length, "question paper"), plural(subject.notes.length, "note"), "Free, no sign-up"],
  };
}

/** One sentence on what the resource is, for its page and its meta description. */
/**
 * The kind's word and the title, without saying the kind twice: a syllabus titled "Syllabus" is "syllabus", not
 * "syllabus, Syllabus"; a title that already names it ("Syllabus 2024") drops the word.
 */
function kindAndTitle(word: string, title: string) {
  const rest = title.trim();
  if (rest.toLowerCase() === word.toLowerCase()) return { word, rest: "" };
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`\\b${escaped}\\b`, "i").test(rest)) return { word: "", rest };
  return { word, rest };
}

export function resourceSummary(resource: { kind: ResourceKind; title: string; subject: SubjectContext }) {
  const words = kindWords[resource.kind];
  const { word, rest } = kindAndTitle(words.one, resource.title);
  // "Old question paper" unless the paper is a model question, which isn't old.
  const one = word && resource.kind === "question_paper" && !/model/i.test(resource.title) ? `old ${word}` : word;
  const name = one ? `${resource.subject.name} ${one}${rest ? `, ${rest}` : ""}` : `${resource.subject.name} ${rest}`;
  return `${name}, for ${subjectPlace(resource.subject)}. Read ${words.it} here or download ${words.it}.`;
}

export function resourceMetadata(resource: {
  kind: ResourceKind;
  title: string;
  slug: string;
  description: string | null;
  subject: Subject;
}): Metadata {
  const path = canonicalSubjectPath(resource.subject);
  const { word, rest } = kindAndTitle(kindWords[resource.kind].one, resource.title);
  // "Basic Mathematics question paper 2023 Fall regular"; a note's title is its unit, so it follows a comma.
  const name = !word
    ? `${resource.subject.name} ${rest}`
    : !rest
      ? `${resource.subject.name} ${word}`
      : resource.kind === "question_paper"
        ? `${resource.subject.name} ${word} ${rest}`
        : `${resource.subject.name} ${word}, ${rest}`;
  return {
    title: `${name} · ${searchContext(resource.subject)}`,
    description: resource.description || resourceSummary(resource),
    ...pageUrls(path && resourceHref(path, resource.slug), { ownCard: true }),
  };
}

/** The paper's or note's share image: the subject, then the exam or unit with the marker, then where it belongs. */
export function resourceCard(resource: {
  kind: ResourceKind;
  title: string;
  subject: SubjectContext;
  files: Parameters<typeof filesSummary>[0];
}): ShareCard {
  return {
    eyebrow: resource.kind === "note" ? "Notes" : resourceKindLabel[resource.kind],
    title: resource.subject.name,
    highlight: resource.title,
    context: subjectPlace(resource.subject),
    facts: [filesSummary(resource.files), "Read online or download", "Free"],
  };
}

/** The strip under a university, program, term or class share image: how many subjects, papers and notes. */
export function placeFacts(subjects: { paperCount: number; noteCount: number }[]) {
  const papers = subjects.reduce((sum, subject) => sum + subject.paperCount, 0);
  const notes = subjects.reduce((sum, subject) => sum + subject.noteCount, 0);
  return [plural(subjects.length, "subject"), plural(papers, "question paper"), plural(notes, "note")];
}
