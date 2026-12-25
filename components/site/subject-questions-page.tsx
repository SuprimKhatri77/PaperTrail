import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { FeedIndex } from "@/components/site/feed-client";
import { JsonLd } from "@/components/site/json-ld";
import { PageTitle, SitePage, TopBar } from "@/components/site/page";
import {
  canonicalSubjectPath,
  pageUrls,
  searchContext,
  subjectPlace as placeInWords,
} from "@/components/site/page-meta";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import { formatDate, plural, type SubjectData, subjectCrumbs, subjectPlace } from "@/components/site/resource-meta";
import type { ShareCard } from "@/components/site/share-image";
import {
  type PlaceKind,
  SubjectRailSkeleton,
  SubjectTitleSkeleton,
  SubjectTopBarSkeleton,
} from "@/components/site/skeletons";
import { questionCount, questionIndex, SubjectQuestionsPanel } from "@/components/site/subject-questions";
import { contextBadges, type SubjectPageData } from "@/components/site/subject-view";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import { questionsHref, subjectHref } from "@/lib/catalog/paths";
import { sessionLabel } from "@/lib/catalog/sessions";
import { findMovedSubject, getSubject, type SubjectPath } from "@/lib/catalog/queries";
import { absoluteUrl } from "@/lib/site";

/*
 * A subject's questions as a page of their own (…/[subject]/questions): the questions its past papers ask again and
 * again, each with the exams it was asked in, then practice ones from the syllabus. The subject page has them in a
 * tab; this address is for search engines and answer engines (ChatGPT, Perplexity, Google's AI answers) to read and
 * cite, with a title and a first sentence that say what it is, an Updated date, and the list as structured data.
 */

/** The years the repeated questions were asked in, first and last, or null with none. */
function yearSpan({ questions }: Pick<SubjectData, "questions">) {
  const years = questions.repeated.flatMap((question) => question.exams.map((exam) => exam.year));
  return years.length ? { since: Math.min(...years), until: Math.max(...years) } : null;
}

/** "2019 and 2024", or "2024" when both are the same year. */
const between = ({ since, until }: { since: number; until: number }) =>
  since === until ? `${since}` : `${since} and ${until}`;

/** The page's first sentence: what's on it, for whom, from which years. */
export function questionsSummary(subject: SubjectData) {
  const { repeated, practice } = subject.questions;
  const place = placeInWords(subject);
  const span = yearSpan(subject);
  const practiceLine = practice.length
    ? ` Then ${plural(practice.length, "practice question")} from the syllabus.`
    : "";
  if (!repeated.length || !span) {
    return `${plural(practice.length, "practice question")} for ${subject.name}${place ? `, ${place}` : ""}, suggested from the syllabus.`;
  }
  return `The ${plural(repeated.length, "question")} asked most often in ${subject.name} exams${place ? ` (${place})` : ""}: each asked in two or more exams between ${between(span)}, the most asked first, with the exams it was asked in.${practiceLine}`;
}

export function questionsMetadataFields(subject: SubjectData) {
  const span = yearSpan(subject);
  const { repeated } = subject.questions;
  const context = searchContext(subject);
  return {
    title: repeated.length
      ? `${subject.name} most repeated questions${span ? ` ${span.since === span.until ? span.since : `${span.since}–${span.until}`}` : ""} · ${context}`
      : `${subject.name} practice questions · ${context}`,
    description: `${questionsSummary(subject)} Free, without signing up.`,
    path: (() => {
      const path = canonicalSubjectPath(subject);
      return path ? questionsHref(path) : null;
    })(),
    // Practice questions alone are suggestions, not the exams' own: a page search engines would count as thin.
    indexed: repeated.length > 0,
  };
}

/** The questions page's share image. */
export function questionsCard(subject: SubjectData): ShareCard {
  const span = yearSpan(subject);
  return {
    eyebrow: "Most repeated questions",
    title: subject.name,
    context: placeInWords(subject),
    facts: [
      plural(subject.questions.repeated.length, "repeated question"),
      ...(span ? [span.since === span.until ? `${span.since}` : `${span.since}–${span.until}`] : []),
      "Free, no sign-up",
    ],
  };
}

/** The repeated questions as schema.org's ItemList of Questions, each naming the exams it was asked in. */
function questionsJsonLd(subject: SubjectData, url: string) {
  const { repeated } = subject.questions;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${subject.name} most repeated questions`,
    description: questionsSummary(subject),
    url,
    numberOfItems: repeated.length,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    ...(subject.questions.updated ? { dateModified: subject.questions.updated } : {}),
    itemListElement: repeated.map((question, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${url}#q-${question.id}`,
      item: {
        "@type": "Question",
        name: question.text,
        text: question.text,
        eduQuestionType: "Exam question",
        ...(question.topic ? { keywords: question.topic } : {}),
        description: `Asked in ${plural(question.exams.length, "exam")}: ${question.exams
          .map((exam) => `${exam.year} ${sessionLabel(exam.session)}`)
          .join(", ")}${question.marks ? `; ${question.marks} marks` : ""}.`,
      },
    })),
  };
}

/**
 * The subject at `path` with something on this page, or the 404 page: a subject without published questions has no
 * questions page (an empty one would only disappoint, and read as thin). A subject's old address redirects (308) to
 * its questions page where it lives now.
 */
export async function loadQuestionsPage(path: SubjectPath): Promise<SubjectPageData> {
  const subject = await getSubject(path);
  if (!subject) {
    const moved = await findMovedSubject(path);
    if (moved) permanentRedirect(`${moved}/questions` as Route);
    notFound();
  }
  if (!questionCount(subject.questions)) notFound();
  return { subject, path };
}

export async function questionsPageMetadata(path: SubjectPath): Promise<Metadata> {
  const { subject } = await loadQuestionsPage(path);
  const fields = questionsMetadataFields(subject);
  return {
    title: fields.title,
    description: fields.description,
    ...pageUrls(fields.path, { ownCard: true }),
    robots: fields.indexed ? undefined : { index: false, follow: true },
  };
}

export function SubjectQuestionsView({ page, kind }: { page: Promise<SubjectPageData>; kind: PlaceKind }) {
  return (
    <SitePage
      topBar={
        <Suspense fallback={<SubjectTopBarSkeleton kind={kind} />}>
          <QuestionsTopBar page={page} />
        </Suspense>
      }
      rail={
        <Suspense fallback={<SubjectRailSkeleton />}>
          <QuestionsRail page={page} />
        </Suspense>
      }
    >
      <Suspense fallback={<SubjectTitleSkeleton kind={kind} />}>
        <QuestionsBody page={page} />
      </Suspense>
    </SitePage>
  );
}

async function QuestionsTopBar({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  return (
    <TopBar
      crumbs={[...subjectCrumbs(subject, path, true), { label: "Questions" }]}
      bar={<CatalogBar place={subjectPlace(subject, path, true)} />}
    />
  );
}

async function QuestionsBody({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  const { repeated, updated } = subject.questions;
  return (
    <>
      <JsonLd data={questionsJsonLd(subject, absoluteUrl(questionsHref(path)))} />
      <PageTitle
        title={repeated.length ? `${subject.name}: most repeated questions` : `${subject.name}: practice questions`}
        description={questionsSummary(subject)}
        meta={
          <>
            {subject.code ? <Badge mono>{subject.code}</Badge> : null}
            {contextBadges(subject).map((label) => (
              <Badge key={label}>{label}</Badge>
            ))}
            {updated ? (
              <Badge>
                Updated <time dateTime={updated}>{formatDate(updated)}</time>
              </Badge>
            ) : null}
          </>
        }
      />
      <section id="questions" aria-label="Questions" className="grid scroll-mt-28 gap-8 px-4 py-6 sm:px-6">
        <SubjectQuestionsPanel questions={subject.questions} path={path} />
        <ArrowLink href={subjectHref(path) as Route}>{subject.name}&rsquo;s papers, notes and syllabus</ArrowLink>
      </section>
    </>
  );
}

async function QuestionsRail({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  const groups = questionIndex(subject.questions);
  return (
    <>
      {groups.length ? (
        <RailSection title="On this page">
          <FeedIndex sections={[{ id: "questions", label: "Questions", groups }]} />
        </RailSection>
      ) : null}
      <SubjectRail path={path} place={placeOfSubject(subject)} />
    </>
  );
}
