import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { TreeSubjectsSeed } from "@/components/shell/catalog-tree";
import { programBranches } from "@/components/shell/tree-seed";
import { PageTitle, SitePage } from "@/components/site/page";
import { pageUrls, placeRobots } from "@/components/site/page-meta";
import { activityRail, SitePageSkeleton, SubjectTableSkeleton } from "@/components/site/skeletons";
import { PlaceActivity, RailLinks, RailSection, termLinks } from "@/components/site/rail";
import { SubjectTable } from "@/components/site/subject-list";
import { Badge } from "@/components/ui/badge";
import { Bone } from "@/components/ui/skeletons";
import { ArrowLink } from "@/components/ui/arrow-link";
import { EmptyState } from "@/components/ui/table";
import { programHref, subjectHref, termHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getProgram } from "@/lib/catalog/queries";
import { parseTermSlug, termLabel, termSlug } from "@/lib/catalog/terms";
import type { SearchParams } from "@/lib/list-params";

export async function generateMetadata({ params }: PageProps<"/u/[university]/[program]/[term]">): Promise<Metadata> {
  const { university, program: programSlug, term: termParam } = await params;
  const program = await getProgram(university, programSlug);
  if (!program) notFound();
  const term = parseTermSlug(program.termSystem, program.termCount, termParam);
  if (term === null) notFound();
  const label = termLabel(program.termSystem, term);
  const inTerm = program.subjects.filter((subject) => subject.term === term);
  return {
    title: `${program.shortName ?? program.name} ${label} old questions and notes · ${program.university.name}`,
    description: `Old questions (past papers) and notes for every ${label} subject of ${program.name} at ${program.university.name}, sorted by exam year.`,
    ...pageUrls(termHref(program.university.slug, program.slug, program.termSystem, term), { ownCard: true }),
    robots: placeRobots({
      papers: inTerm.reduce((sum, subject) => sum + subject.paperCount, 0),
      notes: inTerm.reduce((sum, subject) => sum + subject.noteCount, 0),
    }),
  };
}

export default function TermPage({ params, searchParams }: PageProps<"/u/[university]/[program]/[term]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton
          crumbs={[{ label: "Universities", href: universitiesHref }, null, null, null]}
          actions={<Bone className="mr-1 h-2.5 w-24" />}
          meta={1}
          description
          rail={[{ title: "Semesters", kind: "links", rows: 8 }, ...activityRail]}
        >
          <SubjectTableSkeleton rows={4} />
        </SitePageSkeleton>
      }
    >
      <TermDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TermDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/u/[university]/[program]/[term]">["params"];
  searchParams: Promise<SearchParams>;
}) {
  const { university: universitySlug, program: programSlug, term: termParam } = await params;
  const query = await searchParams;
  const program = await getProgram(universitySlug, programSlug);
  if (!program) notFound();
  const term = parseTermSlug(program.termSystem, program.termCount, termParam);
  if (term === null) notFound();

  const { university, termSystem } = program;
  const subjects = program.subjects.filter((subject) => subject.term === term);
  const prev = term > 1 ? term - 1 : null;
  const next = term < program.termCount ? term + 1 : null;

  return (
    <SitePage
      crumbs={[
        { label: "Universities", href: universitiesHref },
        { label: university.name, href: universityHref(university.slug) },
        {
          label: program.shortName ?? program.name,
          href: programHref(university.slug, program.slug),
        },
        { label: termLabel(termSystem, term) },
      ]}
      bar={<CatalogBar place={{ kind: "university", university: university.slug, program: program.slug, term }} />}
      rail={
        <>
          <RailSection title={termSystem === "semester" ? "Semesters" : "Years"}>
            <RailLinks links={termLinks(program, term)} />
          </RailSection>
          <PlaceActivity
            where={{ kind: "program", university: university.slug, program: program.slug }}
            place={program.shortName ?? program.name}
          />
        </>
      }
      actions={
        // On a phone the catalog bar's semester menu stands in for these (the bar needs the room).
        <span className="flex items-center gap-5 pr-1 nav-bar:max-sm:hidden">
          {prev ? (
            <ArrowLink href={termHref(university.slug, program.slug, termSystem, prev)} direction="left">
              {termLabel(termSystem, prev)}
            </ArrowLink>
          ) : null}
          {next ? (
            <ArrowLink href={termHref(university.slug, program.slug, termSystem, next)}>
              {termLabel(termSystem, next)}
            </ArrowLink>
          ) : null}
        </span>
      }
    >
      <TreeSubjectsSeed branches={programBranches(program, term)} />
      <PageTitle
        title={termLabel(termSystem, term)}
        description={program.name}
        meta={
          <Badge>
            {subjects.length} {subjects.length === 1 ? "subject" : "subjects"}
          </Badge>
        }
      />

      <SubjectTable
        params={query}
        subjects={subjects}
        hrefFor={(subject) =>
          subjectHref({
            kind: "program",
            university: university.slug,
            program: program.slug,
            term: termSlug(termSystem, term),
            subject: subject.slug,
          })
        }
        empty={<EmptyState title="No subjects yet" description="No subjects have been added for this term yet." />}
      />
    </SitePage>
  );
}
