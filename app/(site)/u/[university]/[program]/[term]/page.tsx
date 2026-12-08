import { CaretLeft, CaretRight } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageTitle, SitePage, SitePageSkeleton } from "@/components/site/page";
import { PlaceActivity, RailLinks, RailSection, termLinks } from "@/components/site/rail";
import { SubjectTable, SubjectTableSkeleton } from "@/components/site/subject-list";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/table";
import {
  programHref,
  subjectHref,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { getProgram } from "@/lib/catalog/queries";
import { parseTermSlug, termLabel, termSlug } from "@/lib/catalog/terms";

export async function generateMetadata({
  params,
}: PageProps<"/u/[university]/[program]/[term]">): Promise<Metadata> {
  const { university, program: programSlug, term: termParam } = await params;
  const program = await getProgram(university, programSlug);
  if (!program) notFound();
  const term = parseTermSlug(program.termSystem, program.termCount, termParam);
  if (term === null) notFound();
  const label = termLabel(program.termSystem, term);
  return {
    title: `${label} · ${program.shortName ?? program.name} · ${program.university.name}`,
    description: `Question papers and notes for ${label} of ${program.name} at ${program.university.name}.`,
  };
}

export default function TermPage({ params }: PageProps<"/u/[university]/[program]/[term]">) {
  return (
    <Suspense
      fallback={
        <SitePageSkeleton rail>
          <SubjectTableSkeleton />
        </SitePageSkeleton>
      }
    >
      <TermDetail params={params} />
    </Suspense>
  );
}

async function TermDetail({
  params,
}: {
  params: PageProps<"/u/[university]/[program]/[term]">["params"];
}) {
  const { university: universitySlug, program: programSlug, term: termParam } = await params;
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
        <>
          {prev ? (
            <ButtonLink
              href={termHref(university.slug, program.slug, termSystem, prev)}
              variant="secondary"
              size="sm"
            >
              <CaretLeft size={14} aria-hidden />
              {termLabel(termSystem, prev)}
            </ButtonLink>
          ) : null}
          {next ? (
            <ButtonLink
              href={termHref(university.slug, program.slug, termSystem, next)}
              variant="secondary"
              size="sm"
            >
              {termLabel(termSystem, next)}
              <CaretRight size={14} aria-hidden />
            </ButtonLink>
          ) : null}
        </>
      }
    >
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
