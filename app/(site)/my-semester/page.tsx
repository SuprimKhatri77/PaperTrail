import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ContinueReading, MySemester, type PickerShortcut } from "@/components/site/my-semester";
import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { pageUrls } from "@/components/site/page-meta";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/input";
import { papersHref } from "@/lib/catalog/explore";
import { getCatalogCounts, listSchoolClasses, listUniversities } from "@/lib/catalog/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "My semester",
  description:
    "Pick your semester once and see its subjects, each with its old questions, notes, syllabus and repeated questions, plus the papers you opened last. Free, no account.",
  ...pageUrls("/my-semester"),
};

/*
 * A student's start page: their semester's subjects (picked once, kept on the device), the papers they opened
 * last, a search box and the tools. The pick and the history live in localStorage (components/site/my-semester.tsx);
 * this server part sends only the public catalog for the picker.
 */
export default function MySemesterPage() {
  return (
    <SitePage crumbs={[{ label: "My semester" }]}>
      <PageTitle
        title="My semester"
        description="Your subjects, their papers, syllabus and repeated questions, one tap away. Kept on this device: no account needed."
        actions={<ArrowLink href={papersHref}>Browse all papers</ArrowLink>}
      />
      <PageBody className="gap-3">
        <Suspense
          fallback={
            <Panel title="My semester">
              <div aria-busy className="h-40" />
            </Panel>
          }
        >
          <Semester />
        </Suspense>
        <ContinueReading />
        <QuickFind />
        <Tools />
      </PageBody>
    </SitePage>
  );
}

/** The most-used programs as one-tap starts: the ones with the most published papers and notes. */
const SHORTCUTS = 4;

async function Semester() {
  const [universities, classes, counts] = await Promise.all([
    listUniversities(),
    listSchoolClasses(),
    getCatalogCounts(),
  ]);
  const items = (programId: string) => {
    const place = counts.programs[programId];
    return place ? place.papers + place.notes : 0;
  };
  const shortcuts: PickerShortcut[] = universities
    .flatMap((university) =>
      university.programs.map((program) => ({
        university: university.slug,
        programId: program.id,
        label: `${university.shortName ?? university.name} ${program.shortName ?? program.name}`,
        items: items(program.id),
      })),
    )
    .filter((shortcut) => shortcut.items > 0)
    .sort((a, b) => b.items - a.items)
    .slice(0, SHORTCUTS)
    .map(({ university, programId, label }) => ({ university, programId, label }));

  return (
    <MySemester
      universities={universities.map((university) => ({
        slug: university.slug,
        name: university.name,
        shortName: university.shortName,
        programs: university.programs.map((program) => ({
          id: program.id,
          slug: program.slug,
          label: program.shortName ?? program.name,
          termSystem: program.termSystem,
          termCount: program.termCount,
        })),
      }))}
      classes={classes.map(({ id, slug, name }) => ({ id, slug, name }))}
      shortcuts={shortcuts}
    />
  );
}

function QuickFind() {
  return (
    <Panel title="Find a paper" description="A subject, its code or a university.">
      {/* A plain GET form: it works before the page's script has loaded. */}
      <form action="/search" className="flex items-center gap-2 p-4">
        <input
          type="search"
          name="q"
          required
          aria-label="Search papers and notes"
          placeholder="e.g. Numerical Method, CMP 110, TU CSIT"
          className={cn(inputClasses, "min-w-0 flex-1")}
        />
        <Button type="submit" size="sm">
          Search
        </Button>
      </form>
    </Panel>
  );
}

const tools = [
  {
    href: "/tools/project-docs",
    title: "Proposal & report writer",
    detail: "Your project proposal or report, in your university's format, as a PDF or Word file.",
  },
  {
    href: "/tools/slides",
    title: "Defense slides",
    detail: "A slide deck from your report, to present full screen or take as a .pptx.",
  },
];

function Tools() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {tools.map((tool) => (
        <Link
          key={tool.href}
          href={tool.href as Route}
          prefetch={false}
          className="group border border-line bg-surface p-4 transition-colors hover:border-ink/30"
        >
          <p className="text-sm font-medium text-ink group-hover:underline">{tool.title}</p>
          <p className="mt-1 text-[13px] text-ink-soft">{tool.detail}</p>
        </Link>
      ))}
    </div>
  );
}
