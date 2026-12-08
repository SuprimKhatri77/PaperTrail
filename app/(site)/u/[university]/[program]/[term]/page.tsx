import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeading, PageHeadingSkeleton, SitePage } from "@/components/site/page";
import { EmptyLine, SubjectList, SubjectListSkeleton } from "@/components/site/subject-list";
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
    <SitePage>
      <Suspense fallback={<TermSkeleton />}>
        <TermDetail params={params} />
      </Suspense>
    </SitePage>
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
    <>
      <PageHeading
        crumbs={[
          { label: "Universities", href: universitiesHref },
          { label: university.name, href: universityHref(university.slug) },
          {
            label: program.shortName ?? program.name,
            href: programHref(university.slug, program.slug),
          },
          { label: termLabel(termSystem, term) },
        ]}
        eyebrow={program.name}
        title={termLabel(termSystem, term)}
      />

      {subjects.length > 0 ? (
        <SubjectList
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
        />
      ) : (
        <EmptyLine>No subjects added yet.</EmptyLine>
      )}

      <nav
        aria-label="Other terms"
        className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6 text-sm"
      >
        {prev ? (
          <Link
            href={termHref(university.slug, program.slug, termSystem, prev)}
            className="inline-flex items-center gap-2 text-ink-soft transition-colors hover:text-ink"
          >
            <ArrowLeft size={16} aria-hidden />
            {termLabel(termSystem, prev)}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={termHref(university.slug, program.slug, termSystem, next)}
            className="inline-flex items-center gap-2 text-ink-soft transition-colors hover:text-ink"
          >
            {termLabel(termSystem, next)}
            <ArrowRight size={16} aria-hidden />
          </Link>
        ) : null}
      </nav>
    </>
  );
}

function TermSkeleton() {
  return (
    <>
      <PageHeadingSkeleton />
      <SubjectListSkeleton />
    </>
  );
}
