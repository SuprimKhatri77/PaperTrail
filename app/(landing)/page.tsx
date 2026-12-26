import { ArrowRight, FileDoc, FileText, KeyReturn, MagnifyingGlass, TreeStructure } from "@phosphor-icons/react/ssr";

import { FaqItem } from "@/components/landing/faq-item";
import type { Metadata, Route } from "next";
import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";

import { Corners, Frame, Mark, Mono, Section, SectionHead } from "@/components/landing/frame";
import { KeyLink, SearchKeyButton } from "@/components/landing/key-link";
import { OnThisPage } from "@/components/landing/on-this-page";
import {
  BrowsePreview,
  type BrowseProgram,
  ExplorerPreview,
  PeekPreview,
  type PreviewRow,
  SearchPreview,
} from "@/components/landing/previews";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { SathiPreview } from "@/components/landing/sathi-preview";
import { SlidesPreview } from "@/components/landing/slides-preview";
import { TierCards } from "@/components/site/pricing";
import { ToolTabs } from "@/components/landing/tool-tabs";
import { ArrowLink } from "@/components/ui/arrow-link";
import { HoverGlide } from "@/components/ui/hover-glide";
import { formatCompact } from "@/components/site/dashboard";
import { JsonLd } from "@/components/site/json-ld";
import { RailSection } from "@/components/site/rail";
import { papersHref } from "@/lib/catalog/explore";
import { classHref, programHref, resourceHref, subjectHref, subjectPathOf, universityHref } from "@/lib/catalog/paths";
import {
  getCatalogCounts,
  getDashboard,
  getProgram,
  getSubject,
  listRecentResources,
  listResourcePage,
  listResourceYears,
  listSchoolClasses,
  listUniversities,
  noCounts,
  type PlaceCounts,
  sumCounts,
} from "@/lib/catalog/queries";
import { searchCatalog } from "@/lib/catalog/search";
import { searchContext } from "@/lib/catalog/search-results";
import { termLabel, termNumbers } from "@/lib/catalog/terms";
import { formatGroups, universities as formats, offersKind, writerHref } from "@/lib/project-docs/universities";
import { absoluteUrl, site } from "@/lib/site";
import { yearsLabel } from "@/lib/catalog/years";

const description =
  "Free old questions (past question papers), model questions and notes for university courses and school classes in Nepal, sorted by university, program, semester, subject and exam year.";

export const metadata: Metadata = {
  title: { absolute: `${site.name} · Past papers and notes, sorted` },
  description,
  alternates: { canonical: "/" },
};

// Who runs the site, with the logo Google may show beside it in results. Social profiles (sameAs) come once the
// site has them.
const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": absoluteUrl("/#organization"),
  name: site.name,
  url: absoluteUrl("/"),
  logo: absoluteUrl("/icon-512.png"),
  email: site.email,
};

// The site and who publishes it. No SearchAction: Google retired the search box in results (Nov 2024), and
// /search is kept out of crawling (robots.ts).
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  url: absoluteUrl("/"),
  publisher: { "@id": absoluteUrl("/#organization") },
};

const sections = [
  { id: "top", label: "Every paper" },
  { id: "how", label: "How it works" },
  { id: "tools", label: "Tools" },
  { id: "write", label: "Proposal & report" },
  { id: "sathi", label: "Write with AI" },
  { id: "slides", label: "Defense slides" },
  { id: "pricing", label: "Pricing" },
  { id: "places", label: "Universities and classes" },
  { id: "why", label: "Why Hernehoraa" },
  { id: "start", label: "Get started" },
  { id: "faq", label: "FAQ" },
];

const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

type Place = {
  university: { shortName: string | null } | null;
  program: { shortName: string | null; name: string; termSystem: "semester" | "annual" } | null;
  schoolClass: { name: string } | null;
  subject: { term: number | null };
};

/** "TU · BSc CSIT · Semester 2" or "Class 10". */
function placeOf(row: Place) {
  if (row.schoolClass) return row.schoolClass.name;
  return [
    row.university?.shortName,
    row.program?.shortName ?? row.program?.name,
    row.program && row.subject.term !== null ? termLabel(row.program.termSystem, row.subject.term) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function plural(count: number, one: string, many: string) {
  return `${formatCompact(count)} ${count === 1 ? one : many}`;
}

/** "4 universities", or a plain phrase while there are none (never "0 universities"). */
function countOr(count: number, one: string, many: string, none: string) {
  return count ? plural(count, one, many) : none;
}

function placesLede(universities: number, classes: number) {
  const places = [
    universities === 0 ? null : universities === 1 ? "one university" : `${universities} universities`,
    classes === 0 ? null : plural(classes, "school class", "school classes"),
  ].filter(Boolean);
  if (places.length === 0) {
    return "Each university program and school class gets its own pages, by semester and subject, as its papers are added.";
  }
  return `Papers from ${places.join(" and ")}, each under its own program, semester and subject. More are added as they are collected.`;
}

export default async function LandingPage() {
  const [dashboard, universities, classes, counts, popular, years, recent] = await Promise.all([
    getDashboard(),
    listUniversities(),
    listSchoolClasses(),
    getCatalogCounts(),
    listResourcePage({ q: "", kind: null, where: null, year: null, sort: "views", page: 1 }),
    listResourceYears(),
    listRecentResources(4),
  ]);
  const { totals } = dashboard;

  const universityTotals = universities.map((university) => ({
    university,
    totals: sumCounts(university.programs.map((program) => counts.programs[program.id])),
  }));
  // The rail and the cards show the six universities with the most content; "View all" lists the rest.
  const featured = [...universityTotals]
    .sort((a, b) => b.totals.papers + b.totals.notes - (a.totals.papers + a.totals.notes))
    .slice(0, 6);
  const classTotals = classes.map((schoolClass) => ({
    schoolClass,
    totals: counts.classes[schoolClass.id] ?? noCounts,
  }));

  // The program with the most subjects stands in for "browse".
  const biggest = universities
    .flatMap((university) => university.programs.map((program) => ({ university, program })))
    .sort((a, b) => (counts.programs[b.program.id]?.subjects ?? 0) - (counts.programs[a.program.id]?.subjects ?? 0))[0];

  const topPaper = popular.rows.find((row) => row.kind === "question_paper");
  const topPaperPath = topPaper ? subjectPathOf(topPaper) : null;
  const searchWord = (dashboard.topViewed[0]?.subject.name ?? "mathematics").split(/\s+/)[0]!.toLowerCase();

  const [program, peekSubject, search] = await Promise.all([
    biggest ? getProgram(biggest.university.slug, biggest.program.slug) : null,
    topPaperPath ? getSubject(topPaperPath) : null,
    searchCatalog(searchWord),
  ]);

  const browse: BrowseProgram | null =
    program && biggest
      ? (() => {
          const firstTerm = program.subjects[0]?.term ?? 1;
          return {
            university: { name: program.university.name, slug: program.university.slug },
            program: { label: program.shortName ?? program.name, slug: program.slug },
            siblings: biggest.university.programs
              .filter((sibling) => sibling.id !== program.id)
              .map((sibling) => sibling.shortName ?? sibling.name),
            term: termLabel(program.termSystem, firstTerm),
            terms: termNumbers(Math.min(program.termCount, 5)).map((term) => termLabel(program.termSystem, term)),
            subjects: program.subjects
              .filter((subject) => subject.term === firstTerm)
              .slice(0, 6)
              .map((subject) => ({
                id: subject.id,
                name: subject.name,
                code: subject.code,
                papers: subject.paperCount,
                notes: subject.noteCount,
              })),
          };
        })()
      : null;

  const previewRows: PreviewRow[] = popular.rows.slice(0, 7).map((row) => ({
    id: row.id,
    title: row.title,
    subject: row.subject.name,
    where: placeOf(row),
    kind: row.kind === "note" ? "note" : "paper",
    year: yearsLabel(row) || null,
    views: row.viewCount,
    downloads: row.downloadCount,
  }));

  const oldestYear = years.at(-1);
  const newestYear = years[0];

  const tabs = [
    {
      id: "browse",
      label: "Browse",
      summary: "University, program, semester, subject: the catalog follows your syllabus, with counts on every row.",
      href: "/universities" as Route,
      cta: "Browse universities",
      preview: browse ? <BrowsePreview data={browse} /> : <EmptyPreview />,
    },
    {
      id: "explorer",
      label: "Papers explorer",
      summary: "Every paper and note in one table. Filter by place, kind and year, and sort by views or downloads.",
      href: papersHref,
      cta: "Open the explorer",
      preview: previewRows.length ? <ExplorerPreview rows={previewRows} /> : <EmptyPreview />,
    },
    {
      id: "peek",
      label: "Peek",
      summary:
        "Open a paper beside the list, step through the rest with j and k, and download without leaving the table.",
      href: peekSubject && topPaperPath ? subjectHref(topPaperPath) : papersHref,
      cta: "Try it on a subject",
      preview: peekSubject ? (
        <PeekPreview
          subject={peekSubject.name}
          rows={peekSubject.papers.slice(0, 7).map((paper) => ({
            id: paper.id,
            year: yearsLabel(paper) || "—",
            exam: paper.examLabel ?? paper.title,
          }))}
        />
      ) : (
        <EmptyPreview />
      ),
    },
    {
      id: "search",
      label: "Search",
      summary: "Press / or ⌘K anywhere. Type a subject, a course code or a year and jump straight to it.",
      href: `/search?q=${encodeURIComponent(searchWord)}` as Route,
      cta: `Search “${searchWord}”`,
      preview: (
        <SearchPreview
          data={{
            query: searchWord,
            subjects: search.subjects.slice(0, 2).map((row) => ({
              id: row.id,
              name: row.subject.name,
              code: row.subject.code,
              context: searchContext(row),
            })),
            resources: search.resources.slice(0, 3).map((row) => ({
              id: row.id,
              kind: row.kind,
              title: row.title,
              context: `${row.subject.name} · ${searchContext(row)}`,
            })),
          }}
        />
      ),
    },
  ];

  return (
    <>
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={websiteJsonLd} />
      <aside aria-label="What's new">
        <Link
          href={papersHref}
          className="group flex h-8 items-center justify-center gap-1.5 bg-ink px-4 text-[12px] text-paper dark:border-b dark:border-lp-line dark:bg-lp-panel dark:text-ink"
        >
          <span className="hidden sm:inline">New: every paper and note in one filterable table</span>
          <span className="sm:hidden">New: the papers explorer</span>
          <span className="inline-flex items-center gap-1 underline underline-offset-2">
            Try it <ArrowRight size={11} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </aside>

      <SiteNav />

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-rows-[1fr_auto] lg:grid-cols-[minmax(0,1fr)_220px] xl:grid-cols-[250px_minmax(0,1fr)_220px]">
        {/* The rails run to the bottom of the page; the footer sits between them, as on langfuse.com. */}
        <aside
          aria-label="Library at a glance"
          className="hidden border-r border-lp-line xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:block"
        >
          <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
            <RailSection title="Library">
              <dl className="grid gap-2">
                {[
                  ["Question papers", totals.papers],
                  ["Notes", totals.notes],
                  ["Subjects", totals.subjects],
                  ["Universities", totals.universities],
                  ["Views", totals.views],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between text-[13px]">
                    <dt className="text-ink-muted">{label}</dt>
                    <dd className="tabular text-ink">{formatCompact(value as number)}</dd>
                  </div>
                ))}
              </dl>
            </RailSection>
            <RailSection title="Most viewed" link={{ href: "/papers?sort=views" as Route, label: "View all" }}>
              <HoverGlide items="li" pad={6}>
                <ul className="grid gap-3">
                  {dashboard.topViewed.slice(0, 4).map((row) => {
                    const path = subjectPathOf(row);
                    return path ? (
                      <li key={row.id}>
                        <Link
                          href={resourceHref(path, row.slug)}
                          className="block text-[13px] leading-snug text-ink-soft hover:text-ink"
                        >
                          {row.subject.name} · {row.title}
                        </Link>
                        <Mono>{formatCompact(row.viewCount)} views</Mono>
                      </li>
                    ) : null;
                  })}
                </ul>
              </HoverGlide>
            </RailSection>
            <RailSection title="Recently added" link={{ href: papersHref, label: "View all" }}>
              <HoverGlide items="li" pad={6}>
                <ul className="grid gap-3">
                  {recent.map((row) => {
                    const path = subjectPathOf(row);
                    return path ? (
                      <li key={row.id}>
                        <Link
                          href={resourceHref(path, row.slug)}
                          className="block text-[13px] leading-snug text-ink-soft hover:text-ink"
                        >
                          {row.subject.name} · {row.title}
                        </Link>
                        <Mono>
                          {row.publishedAt ? shortDate.format(row.publishedAt) : "—"} · {placeOf(row)}
                        </Mono>
                      </li>
                    ) : null;
                  })}
                </ul>
              </HoverGlide>
            </RailSection>
            <RailSection title="Universities" link={{ href: "/universities" as Route, label: "View all" }}>
              <HoverGlide items="li" pad={6}>
                <ul className="grid gap-1.5">
                  {featured.map(({ university, totals: place }) => (
                    <li key={university.id} className="flex items-baseline justify-between gap-2 text-[13px]">
                      <Link href={universityHref(university.slug)} className="truncate text-ink-soft hover:text-ink">
                        {university.name}
                      </Link>
                      <span className="tabular shrink-0 font-mono text-[11px] text-ink-muted">
                        {place.papers + place.notes || "No papers yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              </HoverGlide>
            </RailSection>
          </div>
        </aside>

        <main className="lp-hatch min-w-0 lg:col-start-1 lg:row-start-1 xl:col-start-2">
          <div className="mx-auto max-w-[860px] px-4 sm:px-8">
            {/* Hero */}
            <section id="top" aria-labelledby="top-title" className="scroll-mt-24 pt-10 sm:pt-14">
              <Frame className="lp-rise">
                <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-lp-line px-4 py-2.5 text-[13px] text-ink-muted">
                  {totals.papers + totals.notes === 0 ? (
                    <span>The library is just getting started: papers show up here as they are added.</span>
                  ) : (
                    <>
                      <span>
                        <b className="font-semibold text-ink">{formatCompact(totals.papers)}</b> question papers
                      </span>
                      <span aria-hidden>·</span>
                      <span>
                        <b className="font-semibold text-ink">{formatCompact(totals.notes)}</b> notes
                      </span>
                      <span aria-hidden>·</span>
                      <span>
                        <b className="font-semibold text-ink">{totals.universities}</b>{" "}
                        {totals.universities === 1 ? "university" : "universities"} and{" "}
                        <b className="font-semibold text-ink">{totals.classes}</b>{" "}
                        {totals.classes === 1 ? "class" : "classes"}
                      </span>
                    </>
                  )}
                </p>
                <div className="px-5 pt-12 pb-12 text-center sm:px-10 sm:pt-16">
                  <h1
                    id="top-title"
                    className="mx-auto max-w-[22ch] text-[2.75rem] leading-[1.12] font-medium tracking-[-0.035em] text-balance text-ink sm:text-[4.25rem]"
                  >
                    <Mark sweep>
                      Exam aayo?
                      <br />
                      Aba ta herne hola ne.
                    </Mark>
                  </h1>
                  <p className="mx-auto mt-8 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                    Every past question paper by exam year and every note by unit, for your university course or school
                    class, all sorted. Open one in a click, download it for later. Free, with no sign-up.
                  </p>
                  <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <KeyLink href={papersHref} shortcut="b" tone="dark">
                      Browse papers
                    </KeyLink>
                    <KeyLink href={"/universities" as Route} shortcut="u">
                      Find your university
                    </KeyLink>
                    <SearchKeyButton>
                      <MagnifyingGlass size={14} aria-hidden />
                      Search
                    </SearchKeyButton>
                  </div>
                  <p className="mt-6 text-[13px] text-ink-muted">
                    <span className="mr-2 bg-lp-mark px-1 font-mono text-[10px] text-ink">new</span>
                    <Link
                      href={"/proposal-report" as Route}
                      className="text-ink-soft underline underline-offset-4 hover:text-ink"
                    >
                      Write your project proposal and report in PU or TU format
                    </Link>
                  </p>
                </div>
                {universityTotals.length || classes.length ? (
                  <ul className="grid grid-cols-2 border-t border-lp-line sm:grid-cols-3 lg:grid-cols-5">
                    {universityTotals.slice(0, 4).map(({ university, totals: place }) => (
                      <PlaceTile
                        key={university.id}
                        href={universityHref(university.slug)}
                        mark={university.shortName ?? university.name}
                        name={university.name}
                        meta={place.papers + place.notes ? plural(place.papers, "paper", "papers") : "No papers yet"}
                      />
                    ))}
                    {classes.length ? (
                      <PlaceTile
                        href={"/classes" as Route}
                        mark="School"
                        name={classes.map((schoolClass) => schoolClass.name.replace("Class ", "")).join(", ")}
                        meta={plural(sumCounts(classTotals.map((item) => item.totals)).papers, "paper", "papers")}
                      />
                    ) : null}
                  </ul>
                ) : null}
              </Frame>
            </section>

            {/* How it works */}
            <Section id="how">
              <SectionHead
                id="how"
                title={
                  <>
                    Four clicks from panic <Mark>to the right paper.</Mark>
                  </>
                }
                lede="Hernehoraa is organised the way your exams are. Pick where you study, then the subject, and every paper and note for it is in one place, newest year first."
              />
              <Flow
                steps={[
                  {
                    title: "University",
                    detail: countOr(totals.universities, "university", "universities", "where you study"),
                    example: biggest?.university.shortName ?? "TU",
                  },
                  {
                    title: "Program",
                    detail: countOr(
                      universities.reduce((sum, university) => sum + university.programs.length, 0),
                      "program",
                      "programs",
                      "your course",
                    ),
                    example: biggest ? (biggest.program.shortName ?? biggest.program.name) : "BCA",
                  },
                  { title: "Semester", detail: "semesters or years", example: browse?.term ?? "Semester 1" },
                  {
                    title: "Subject",
                    detail: countOr(totals.subjects, "subject", "subjects", "your subject"),
                    example: browse?.subjects[0]?.name ?? "Mathematics",
                  },
                  {
                    title: "Paper",
                    detail:
                      totals.papers + totals.notes
                        ? `${plural(totals.papers, "paper", "papers")}, ${plural(totals.notes, "note", "notes")}`
                        : "papers and notes",
                    example: newestYear ? `${newestYear} papers` : "Notes",
                    highlight: true,
                  },
                ]}
              />
            </Section>

            {/* Tools */}
            <Section id="tools" className="pt-4">
              <SectionHead
                id="tools"
                title={
                  <>
                    Less scrolling through group chats, <Mark>more actual studying.</Mark>
                  </>
                }
                lede="Browse by course, filter every paper at once, peek without leaving the list, and search from anywhere with one key."
              />
              <Frame className="lp-reveal mt-10">
                <ToolTabs tabs={tabs} />
              </Frame>
            </Section>

            {/* Proposal and report writer */}
            <Section id="write" className="pt-4">
              <SectionHead
                id="write"
                title={
                  <>
                    Report lekhna jhyau lagyo? <Mark>We&rsquo;ll do the formatting.</Mark>
                  </>
                }
                lede="You write the chapters. The cover, approval letters, contents, numbered headings and captions come out in your university’s format, ready to hand in. Free to write with no sign-up; a code for your document unlocks the PDF and Word file."
              />
              <Frame className="lp-reveal mt-10">
                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-lp-line px-5 py-3">
                  <Mono>Pick your format</Mono>
                  <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <ArrowLink href={"/proposal-report" as Route}>See it in action</ArrowLink>
                    <ArrowLink href={writerHref() as Route}>Open the writer</ArrowLink>
                  </span>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_250px]">
                  <div className="space-y-6 px-5 py-5">
                    {formatGroups.map((group) => (
                      <div key={group.name}>
                        <Mono>{group.name}</Mono>
                        <ul className="lp-tree mt-2 [--tree-mid:1.2rem]">
                          {group.formats.map((key) => (
                            <li key={key} className="py-2">
                              <p className="flex min-w-0 items-baseline gap-2">
                                <span className="shrink-0 text-[15px] font-medium text-ink">
                                  {formats[key].programme}
                                </span>
                                <span className="truncate text-[13px] text-ink-muted">
                                  {formats[key].programmeName}
                                </span>
                              </p>
                              {/* Not prefetched: they carry a query (see writerHref). */}
                              <HoverGlide items="a[href]" pad={5} className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
                                <DotLink href={writerHref(key, "proposal") as Route} prefetch={false}>
                                  Proposal
                                </DotLink>
                                <DotLink href={writerHref(key, "report") as Route} prefetch={false}>
                                  Report
                                </DotLink>
                                {offersKind(key, "internship") ? (
                                  <DotLink href={writerHref(key, "internship") as Route} prefetch={false}>
                                    Internship report
                                  </DotLink>
                                ) : null}
                              </HoverGlide>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  <dl className="grid content-start gap-5 border-t border-lp-line bg-lp-bg/50 px-5 py-5 lg:border-t-0 lg:border-l">
                    {(
                      [
                        [
                          FileText,
                          "The pages, done for you",
                          "Cover, approvals, contents and lists of figures, numbered as you write.",
                        ],
                        [
                          TreeStructure,
                          "Diagrams as you type",
                          "Gantt chart, use case and data flow diagrams, and UML on a canvas.",
                        ],
                        [FileDoc, "PDF and Word", "Download either; a draft file carries your work to another device."],
                      ] as const
                    ).map(([Icon, term, detail]) => (
                      <div key={term} className="flex gap-3">
                        <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-muted" />
                        <div>
                          <dt className="text-[14px] text-ink">{term}</dt>
                          <dd className="mt-0.5 text-[13px] leading-relaxed text-ink-soft">{detail}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>
                </div>
              </Frame>
            </Section>

            {/* Places */}
            <Section id="sathi" className="pt-4">
              <SectionHead
                id="sathi"
                title={
                  <>
                    Ajhai alchhi lagyo? <Mark>Euta sathi dinchhau.</Mark>
                  </>
                }
                lede="Tell it your project's name and watch it cook. Write with AI drafts your chapters and the diagrams that go with them, in your university's format. Then read it through and make it yours: you're the one defending it."
              />
              <Frame className="lp-reveal mt-10">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lp-line px-5 py-3">
                  <Mono>Write with AI</Mono>
                  <ArrowLink href={writerHref() as Route}>Try it in the writer</ArrowLink>
                </div>
                <div className="p-3 sm:p-5">
                  <SathiPreview />
                </div>
              </Frame>
            </Section>

            <Section id="slides" className="pt-4">
              <SectionHead
                id="slides"
                title={
                  <>
                    Defense ko dar lagyo? <Mark>Slides hami banaidinchhau.</Mark>
                  </>
                }
                lede="Your report becomes a defense deck: the problem, the objectives, your diagrams, the Gantt chart and the conclusion. Fix the words on the slide itself, pick your colours, and rehearse full screen before the day."
              />
              <Frame className="lp-reveal mt-10">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lp-line px-5 py-3">
                  <Mono>Defense slides</Mono>
                  <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <ArrowLink href={"/tools/project-docs/slides" as Route}>Make your slides</ArrowLink>
                    <ArrowLink href={"/tools/slides" as Route}>Slides for any other class</ArrowLink>
                  </span>
                </div>
                <div className="p-5 sm:p-8">
                  <SlidesPreview />
                </div>
                <dl className="grid border-t border-lp-line sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ["Type on the slide", "Click a title or a point and change it right there."],
                    ["Your style", "Four styles, your own colour, and light or dark paper."],
                    ["Present full screen", "Arrows to move on, N for your notes, B to blank the screen."],
                    ["PowerPoint and PDF", "Take a .pptx to the defense, notes included, or print it."],
                  ].map(([term, detail]) => (
                    <div
                      key={term}
                      className="border-b border-lp-line px-5 py-4 last:border-b-0 sm:nth-[odd]:border-r lg:border-r lg:border-b-0 lg:last:border-r-0 sm:nth-last-[-n+2]:border-b-0"
                    >
                      <dt className="text-[14px] text-ink">{term}</dt>
                      <dd className="mt-1 text-[13px] leading-relaxed text-ink-soft">{detail}</dd>
                    </div>
                  ))}
                </dl>
              </Frame>
            </Section>

            <Section id="pricing" className="pt-4">
              <SectionHead
                id="pricing"
                title={
                  <>
                    Papers are free. <Mark>Your report is one code.</Mark>
                  </>
                }
                lede="Write and preview as much as you like. When it's ready, a code for your document unlocks its Word and PDF downloads: pay once by eSewa or Khalti, fix and download again until you hand it in."
              />
              <Frame className="lp-reveal mt-10">
                <TierCards />
              </Frame>
              <p className="mt-4 text-right">
                <ArrowLink href={"/pricing" as Route}>See what a code covers</ArrowLink>
              </p>
            </Section>

            <Section id="places" className="pt-4">
              <SectionHead
                id="places"
                title={
                  <>
                    Sorted like your syllabus, <Mark>not like a group chat.</Mark>
                  </>
                }
                lede={placesLede(universities.length, classes.length)}
              />
              {featured.length === 0 && classTotals.length === 0 ? (
                <div className="lp-reveal mt-10">
                  <EmptyPreview />
                </div>
              ) : (
                <Frame className="lp-reveal mt-10">
                  <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-lp-line px-5 py-3">
                    <Mono>University → program → semester → subject</Mono>
                    <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
                      <ArrowLink href={"/universities" as Route}>All universities</ArrowLink>
                      {classTotals.length ? <ArrowLink href={"/classes" as Route}>All classes</ArrowLink> : null}
                    </span>
                  </div>
                  {/* Columns, not a grid: each place keeps its own height, so an odd count leaves no empty cell. */}
                  <div className="sm:columns-2 sm:gap-0 sm:[column-rule:1px_solid_var(--color-lp-line)]">
                    {featured.map(({ university, totals: place }) => (
                      <PlaceGroup
                        key={university.id}
                        href={universityHref(university.slug)}
                        name={university.name}
                        meta={university.location}
                        totals={place}
                        rows={university.programs.map((item) => ({
                          id: item.id,
                          href: programHref(university.slug, item.slug),
                          label: item.shortName ?? item.name,
                          detail: item.shortName ? item.name : null,
                          totals: counts.programs[item.id] ?? noCounts,
                        }))}
                      />
                    ))}
                    {classTotals.length ? (
                      <PlaceGroup
                        href={"/classes" as Route}
                        name="School classes"
                        meta="board exams"
                        totals={sumCounts(classTotals.map((item) => item.totals))}
                        rows={classTotals.map(({ schoolClass, totals: place }) => ({
                          id: schoolClass.id,
                          href: classHref(schoolClass.slug),
                          label: schoolClass.name,
                          detail: null,
                          totals: place,
                        }))}
                      />
                    ) : null}
                  </div>
                </Frame>
              )}
            </Section>

            {/* Why */}
            <Section id="why" className="pt-4">
              <SectionHead
                id="why"
                title={
                  <>
                    <Mark>Why</Mark> Hernehoraa?
                  </>
                }
                lede="Past papers are the best way to prepare for an exam, but they live in blurry photos, 300-message group chats and that one senior’s photocopy. Hernehoraa keeps them in one place, in order."
              />
              <dl className="lp-reveal mt-10 border-t border-lp-line">
                {[
                  [
                    "Organised like your syllabus",
                    "University, program, semester or year, then subject: the same path your exams follow.",
                  ],
                  [
                    "Every year in one place",
                    oldestYear && newestYear
                      ? `Question papers by exam year, ${newestYear} back to ${oldestYear}, regular and back exams side by side.`
                      : "Question papers by exam year, regular and back exams side by side.",
                  ],
                  ["Notes by unit", "Whole-subject notes and unit notes sit next to the papers they help with."],
                  ["Opens in a click", "Peek at a paper beside the list and step through the rest with j and k."],
                  [
                    "Free, no account",
                    "Nothing to sign up for: no login, no OTP, no “share with five friends to unlock”. View and download every paper and note.",
                  ],
                  [
                    "Fast on any phone",
                    "Pages are light and cached, so they open quickly, even on the last 200 MB of your data pack.",
                  ],
                  [
                    "Share the exact paper",
                    "Every paper has its own link. Drop it in your class group before someone asks “kasai sanga paper cha?”",
                  ],
                  ["Keyboard friendly", "Press / or ⌘K to search from any page; every main button has a key."],
                ].map(([term, detail]) => (
                  <div key={term} className="grid gap-1 border-b border-lp-line py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
                    <dt className="text-[15px] text-ink">{term}</dt>
                    <dd className="text-[15px] leading-relaxed text-ink-soft">{detail}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            {/* Get started */}
            <Section id="start" className="pt-4">
              <div className="lp-reveal flex flex-wrap items-end justify-between gap-6">
                <div>
                  <h2
                    id="start-title"
                    className="text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink sm:text-[3.25rem]"
                  >
                    <Mark>Herne hora?</Mark>
                    <br />
                    Your paper is seconds away.
                  </h2>
                  <p className="mt-4 text-[15px] text-ink-soft">
                    Free: <span className="text-ink">every paper and note</span>. No sign-up, no limits.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <KeyLink href={papersHref} shortcut="b" tone="dark">
                    Browse papers
                  </KeyLink>
                  <KeyLink href={"/universities" as Route} shortcut="u">
                    Find your university
                  </KeyLink>
                </div>
              </div>
              <Frame className="lp-reveal mt-10">
                {/* A real search: Enter opens /search with the words (a plain GET form, so it works before the
                    script loads too). The ink line under the row grows in on focus, like the site's inputs. */}
                <Form
                  action="/search"
                  role="search"
                  className="relative flex items-center gap-3 border-b border-lp-line py-2 pr-2 pl-5 after:absolute after:-bottom-px after:left-0 after:h-0.5 after:w-0 after:bg-ink after:transition-[width] after:duration-300 after:ease-out focus-within:after:w-full motion-reduce:after:transition-none"
                >
                  <MagnifyingGlass size={18} aria-hidden className="shrink-0 text-ink-muted" />
                  <label htmlFor="start-q" className="sr-only">
                    Search papers and notes
                  </label>
                  <input
                    id="start-q"
                    name="q"
                    type="search"
                    required
                    maxLength={100}
                    autoComplete="off"
                    enterKeyHint="search"
                    placeholder="Subject, code or year"
                    className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 shrink-0 items-center gap-2 bg-ink px-3 text-[13px] font-medium text-paper transition-[background-color,transform] duration-150 ease-out hover:bg-ink/88 active:scale-[0.97]"
                  >
                    Search
                    <KeyReturn size={14} aria-hidden className="opacity-70 max-sm:hidden" />
                  </button>
                </Form>
                <div className="px-5 py-3.5">
                  <HoverGlide items="a[href]" pad={5} className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
                    <Mono>Try</Mono>
                    {tryRows(dashboard, search, newestYear).map((row) => (
                      <DotLink key={row.label} href={`/search?q=${encodeURIComponent(row.query)}` as Route}>
                        {row.query}
                      </DotLink>
                    ))}
                  </HoverGlide>
                </div>
                <p className="border-t border-lp-line px-5 py-3 text-[13px] text-ink-muted">
                  Can&rsquo;t find your course?{" "}
                  <Link
                    href={"/universities" as Route}
                    className="text-ink underline underline-offset-4 hover:no-underline"
                  >
                    Browse all universities
                  </Link>{" "}
                  or{" "}
                  <Link href={papersHref} className="text-ink underline underline-offset-4 hover:no-underline">
                    filter every paper
                  </Link>
                  .
                </p>
              </Frame>
            </Section>

            {/* FAQ */}
            <Section id="faq" className="pt-4">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                <h2
                  id="faq-title"
                  className="lp-reveal text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink"
                >
                  Things you&rsquo;d <Mark>ask a senior</Mark>
                </h2>
                <div className="border-t border-lp-line">
                  {faq(
                    universities.map((university) => university.name),
                    classes.map((schoolClass) => schoolClass.name),
                  ).map(([question, answer], index) => (
                    <FaqItem
                      key={question}
                      question={question}
                      defaultOpen={index === 0}
                      className="border-b border-lp-line"
                    >
                      {answer}
                    </FaqItem>
                  ))}
                </div>
              </div>
            </Section>
          </div>
        </main>

        <SiteFooter className="min-w-0 lg:col-start-1 lg:row-start-2 xl:col-start-2" />

        <aside className="hidden border-l border-lp-line lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block xl:col-start-3">
          <div className="sticky top-14 p-5 pt-10">
            <OnThisPage sections={sections} />
          </div>
        </aside>
      </div>
    </>
  );
}

function PlaceTile({ href, mark, name, meta }: { href: Route; mark: string; name: string; meta: string }) {
  return (
    <li className="border-lp-line not-last:border-r max-lg:nth-[2n]:border-r-0 max-sm:border-b">
      <Link
        href={href}
        className="group flex h-full flex-col items-center px-3 py-5 text-center transition-colors hover:bg-lp-bg"
      >
        <span className="text-[22px] font-semibold tracking-[-0.02em] text-ink/70 transition-colors group-hover:text-ink">
          {mark}
        </span>
        <span className="mt-1 line-clamp-1 text-[11px] text-ink-muted">{name}</span>
        <span className="mt-1.5 font-mono text-[10px] text-ink-muted">{meta}</span>
      </Link>
    </li>
  );
}

/** A course or class name behind a small dot: plain text, no box. */
function DotLink({ href, prefetch, children }: { href: Route; prefetch?: false; children: ReactNode }) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className="inline-flex items-center gap-2 text-[14px] text-ink-soft transition-colors hover:text-ink"
    >
      <span aria-hidden className="size-1 shrink-0 rounded-full bg-ink/40" />
      {children}
    </Link>
  );
}

type PlaceRow = { id: string; href: Route; label: string; detail: string | null; totals: PlaceCounts };

/** "12 subjects · 80 papers", or a plain note while a place has nothing yet. */
function countsLine(totals: PlaceCounts) {
  if (!totals.papers && !totals.notes)
    return totals.subjects ? plural(totals.subjects, "subject", "subjects") : "Coming soon";
  return [
    plural(totals.subjects, "subject", "subjects"),
    totals.papers ? plural(totals.papers, "paper", "papers") : null,
    totals.notes ? plural(totals.notes, "note", "notes") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A university (or the school classes) and its programs, each a linked row on a tree line with its counts. */
function PlaceGroup({
  href,
  name,
  meta,
  totals,
  rows,
}: {
  href: Route;
  name: string;
  meta: string | null;
  totals: PlaceCounts;
  rows: PlaceRow[];
}) {
  return (
    <section className="break-inside-avoid border-t border-lp-line px-5 pt-4 pb-3 first:border-t-0 sm:border-t-0 sm:pb-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={href} className="truncate text-[15px] font-medium text-ink underline-offset-4 hover:underline">
          {name}
        </Link>
        {meta ? <Mono className="shrink-0">{meta}</Mono> : null}
      </div>
      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">{countsLine(totals)}</p>
      <HoverGlide items="a[href]" pad={4}>
        <ul className="lp-tree mt-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={row.href}
                className="group flex min-w-0 items-baseline gap-2 py-1.5 text-[14px] text-ink-soft transition-colors hover:text-ink"
              >
                <span className="shrink-0 text-ink">{row.label}</span>
                {row.detail ? (
                  <span className="min-w-0 truncate text-[12.5px] text-ink-muted">{row.detail}</span>
                ) : null}
                <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-ink-muted tabular">
                  {row.totals.papers
                    ? plural(row.totals.papers, "paper", "papers")
                    : row.totals.notes
                      ? plural(row.totals.notes, "note", "notes")
                      : "soon"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </HoverGlide>
    </section>
  );
}

function Flow({ steps }: { steps: { title: string; detail: string; example: string; highlight?: boolean }[] }) {
  return (
    <div className="lp-reveal mt-12">
      <div className="mb-3 hidden grid-cols-5 gap-4 sm:grid">
        <span className="col-span-3">
          <Mark>
            <span className="text-[13px] text-ink">Where you study</span>
          </Mark>
        </span>
        <span className="col-span-2">
          <Mark>
            <span className="text-[13px] text-ink">What you open</span>
          </Mark>
        </span>
      </div>
      <ol className="grid gap-4 sm:grid-cols-5">
        {steps.map((step, index) => (
          <li key={step.title} className="relative">
            <div
              className={
                "relative flex h-full min-h-32 flex-col border bg-lp-panel p-3.5 transition-transform duration-200 hover:-translate-y-0.5 " +
                (step.highlight ? "border-ink/60" : "border-lp-line")
              }
            >
              <Corners />
              <span className="flex items-start justify-between gap-2">
                <span className="text-[19px] leading-tight font-medium tracking-[-0.02em] text-ink">{step.title}</span>
                <span
                  className={"mt-1.5 size-1.5 shrink-0 rounded-full " + (step.highlight ? "bg-success" : "bg-ink/25")}
                />
              </span>
              <span className="mt-auto pt-4 font-mono text-[10.5px] leading-snug text-ink-muted">
                {step.example}
                <br />
                {step.detail}
              </span>
            </div>
            {index < steps.length - 1 ? (
              <ArrowRight
                size={12}
                aria-hidden
                className="absolute top-1/2 -right-[14px] hidden -translate-y-1/2 text-ink/60 sm:block"
              />
            ) : null}
          </li>
        ))}
      </ol>
      <div className="relative mx-[10%] mt-3 hidden h-8 border-x border-b border-ink/30 sm:block">
        <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 border border-lp-line bg-lp-panel px-2 font-mono text-[10px] text-ink-muted">
          next subject, next exam
        </span>
      </div>
    </div>
  );
}

type Search = Awaited<ReturnType<typeof searchCatalog>>;

/** Example searches that work on the current catalog. */
function tryRows(dashboard: Awaited<ReturnType<typeof getDashboard>>, search: Search, newestYear: number | undefined) {
  const rows: { label: string; query: string }[] = [];
  const coded = search.subjects.find((row) => row.subject.code) ?? null;
  const top = dashboard.topViewed[0];
  if (top) rows.push({ label: "Subject", query: top.subject.name });
  if (coded?.subject.code) rows.push({ label: "Course code", query: coded.subject.code });
  const paper = dashboard.topDownloaded.find((row) => row.kind === "question_paper") ?? null;
  if (paper) rows.push({ label: "Subject and year", query: `${paper.subject.name} ${paper.year ?? ""}`.trim() });
  if (newestYear) rows.push({ label: "Exam year", query: `${newestYear}` });
  const school = dashboard.classes[0];
  if (school) rows.push({ label: "School class", query: school.name });
  return rows;
}

function faq(universities: string[], classes: string[]): [string, ReactNode][] {
  const list = (items: string[]) =>
    items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
  return [
    [
      "What is Hernehoraa?",
      "“Herne hora?” is what you ask your friend the night before the exam: shall we look at the past papers? This is where you look: a free library of past question papers and notes for university courses and school classes, sorted by university, program, semester or year, subject and exam year, so you find the exact paper you need.",
    ],
    ["Do I need an account?", "No. Everything is open: browse, view and download without signing up."],
    [
      "Can Hernehoraa help with my project proposal or report?",
      <>
        Yes. The{" "}
        <Link href={writerHref() as Route} className="text-ink underline underline-offset-2">
          proposal and report writer
        </Link>{" "}
        lays out your project in Pokhara University&rsquo;s BCA or BCSIT format, or Tribhuvan University&rsquo;s BCA or
        BSc CSIT format: the cover, the approval pages, the contents and numbered captions. Writing in it is free;
        downloading the PDF or Word file takes a code for your document (
        <Link href={"/pricing" as Route} className="text-ink underline underline-offset-2">
          see pricing
        </Link>
        ).
      </>,
    ],
    [
      "Which universities and classes are covered?",
      <>
        {universities.length ? `${list(universities)}` : "Universities are being added"}
        {classes.length ? `, plus ${list(classes)}` : ""}. More are added as papers are collected —{" "}
        <Link href={"/universities" as Route} className="text-ink underline underline-offset-2">
          see every university
        </Link>
        .
      </>,
    ],
    [
      "How are papers and notes organised?",
      "University papers sit under university → program → semester or year → subject; school papers under class → subject. Question papers are listed by exam year with the exam (regular, back, board); notes are either for the whole subject or for one unit.",
    ],
    [
      "Can I download papers?",
      "Yes. PDF papers download in one click from the list or the paper's page, and notes made of page images can be saved page by page.",
    ],
    [
      "Where do the papers come from?",
      "The Hernehoraa team adds them. Each one is filed under its university, program and exam year (or class and board exam), so you can see exactly which exam it is from.",
    ],
    [
      "Does it work on my phone?",
      "Yes. The whole site works on small screens, papers open in the built-in viewer, and pages are light enough for mobile data.",
    ],
  ];
}

function EmptyPreview() {
  return (
    <div className="flex h-48 items-center justify-center border border-lp-line bg-paper text-[13px] text-ink-muted">
      Nothing here yet — papers show up as they are added.
    </div>
  );
}
