import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { TreeSubjectsSeed } from "@/components/shell/catalog-tree";
import { programBranches } from "@/components/shell/tree-seed";
import { formatCompact } from "@/components/site/dashboard";
import { PageTitle, SitePage, StatStrip } from "@/components/site/page";
import { pageUrls, placeRobots } from "@/components/site/page-meta";
import { PlaceActivity, RailLinks, RailSection, termLinks } from "@/components/site/rail";
import { activityRail, SitePageSkeleton, SubjectTableSkeleton } from "@/components/site/skeletons";
import { GroupedSubjectTable } from "@/components/site/subject-list";
import { WriterStrip, writerFormat } from "@/components/site/writer-strip";
import { Badge } from "@/components/ui/badge";
import { programHref, subjectHref, termHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getCatalogCounts, getProgram, noCounts } from "@/lib/catalog/queries";
import type { SearchParams } from "@/lib/list-params";
import { programLevelLabel, termLabel, termNumbers, termSlug, termSystemLabel } from "@/lib/catalog/terms";

export async function generateMetadata({ params }: PageProps<"/u/[university]/[program]">): Promise<Metadata> {
  const { university, program: programSlug } = await params;
  const [program, counts] = await Promise.all([getProgram(university, programSlug), getCatalogCounts()]);
  if (!program) notFound();
  const unit = program.termSystem === "semester" ? "semester" : "year";
  return {
    title: `${program.shortName ?? program.name} old questions and notes · ${program.university.name}`,
    description: `Old questions (past papers) and notes for every ${unit} of ${program.name} at ${program.university.name}, sorted by subject and exam year.`,
    ...pageUrls(programHref(program.university.slug, program.slug), { ownCard: true }),
    robots: placeRobots(counts.programs[program.id]),
  };
}

export default function ProgramPage({ params, searchParams }: PageProps<"/u/[university]/[program]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton
          crumbs={[{ label: "Universities", href: universitiesHref }, null, null]}
          longTitle
          meta={3}
          stats={["Subjects", "Question papers", "Notes", "Views", "Semesters covered"]}
          rail={[{ title: "Semesters", kind: "links", rows: 8 }, ...activityRail]}
        >
          <SubjectTableSkeleton rows={6} group="Semester" />
        </SitePageSkeleton>
      }
    >
      <ProgramDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProgramDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/u/[university]/[program]">["params"];
  searchParams: Promise<SearchParams>;
}) {
  const { university: universitySlug, program: programSlug } = await params;
  const query = await searchParams;
  const [program, counts] = await Promise.all([getProgram(universitySlug, programSlug), getCatalogCounts()]);
  if (!program) notFound();

  const { university, termSystem } = program;
  const totals = counts.programs[program.id] ?? noCounts;
  const termsWithSubjects = new Set(program.subjects.map((subject) => subject.term)).size;
  const format = writerFormat(university, program);

  const groups = termNumbers(program.termCount).map((term) => ({
    key: term,
    label: (
      <Link
        href={termHref(university.slug, program.slug, termSystem, term)}
        className="hover:text-ink hover:underline hover:underline-offset-4"
      >
        {termLabel(termSystem, term)}
      </Link>
    ),
    name: termLabel(termSystem, term),
    subjects: program.subjects.filter((subject) => subject.term === term),
  }));

  return (
    <SitePage
      crumbs={[
        { label: "Universities", href: universitiesHref },
        { label: university.name, href: universityHref(university.slug) },
        { label: program.shortName ?? program.name },
      ]}
      bar={<CatalogBar place={{ kind: "university", university: university.slug, program: program.slug }} />}
      rail={
        <>
          <RailSection title={termSystem === "semester" ? "Semesters" : "Years"}>
            <RailLinks links={termLinks(program)} />
          </RailSection>
          <PlaceActivity
            where={{ kind: "program", university: university.slug, program: program.slug }}
            place={program.shortName ?? program.name}
          />
        </>
      }
    >
      <TreeSubjectsSeed branches={programBranches(program)} />
      <PageTitle
        title={program.name}
        description={program.description}
        meta={
          <>
            <Badge>{programLevelLabel[program.level]}</Badge>
            <Badge>{termSystemLabel(termSystem)}</Badge>
            <Badge>
              {program.termCount} {termSystem === "semester" ? "semesters" : "years"}
            </Badge>
          </>
        }
      />
      <StatStrip
        items={[
          { label: "Subjects", value: totals.subjects },
          { label: "Question papers", value: formatCompact(totals.papers) },
          { label: "Notes", value: formatCompact(totals.notes) },
          { label: "Views", value: formatCompact(totals.views) },
          {
            label: termSystem === "semester" ? "Semesters covered" : "Years covered",
            value: termsWithSubjects,
            hint: `of ${program.termCount}`,
          },
        ]}
      />
      {format ? <WriterStrip format={format} /> : null}

      <GroupedSubjectTable
        params={query}
        groups={groups}
        groupFilter={{
          label: termSystem === "semester" ? "Semester" : "Year",
          allLabel: termSystem === "semester" ? "All semesters" : "All years",
        }}
        hrefFor={(subject) =>
          subjectHref({
            kind: "program",
            university: university.slug,
            program: program.slug,
            term: termSlug(termSystem, subject.term ?? 0),
            subject: subject.slug,
          })
        }
      />
    </SitePage>
  );
}
