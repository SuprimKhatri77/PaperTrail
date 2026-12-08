import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeading, PageHeadingSkeleton, SitePage } from "@/components/site/page";
import { EmptyLine, SubjectList, SubjectListSkeleton } from "@/components/site/subject-list";
import { subjectHref, termHref, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getProgram } from "@/lib/catalog/queries";
import {
  programLevelLabel,
  termLabel,
  termNumbers,
  termSlug,
  termSystemLabel,
} from "@/lib/catalog/terms";

export async function generateMetadata({
  params,
}: PageProps<"/u/[university]/[program]">): Promise<Metadata> {
  const { university, program: programSlug } = await params;
  const program = await getProgram(university, programSlug);
  if (!program) notFound();
  const unit = program.termSystem === "semester" ? "semester" : "year";
  return {
    title: `${program.shortName ?? program.name} · ${program.university.name}`,
    description: `Question papers and notes for every ${unit} of ${program.name} at ${program.university.name}.`,
  };
}

export default function ProgramPage({ params }: PageProps<"/u/[university]/[program]">) {
  return (
    <SitePage>
      <Suspense fallback={<ProgramSkeleton />}>
        <ProgramDetail params={params} />
      </Suspense>
    </SitePage>
  );
}

async function ProgramDetail({
  params,
}: {
  params: PageProps<"/u/[university]/[program]">["params"];
}) {
  const { university: universitySlug, program: programSlug } = await params;
  const program = await getProgram(universitySlug, programSlug);
  if (!program) notFound();

  const { university, termSystem } = program;
  const terms = termNumbers(program.termCount);

  return (
    <>
      <PageHeading
        crumbs={[
          { label: "Universities", href: universitiesHref },
          { label: university.name, href: universityHref(university.slug) },
          { label: program.shortName ?? program.name },
        ]}
        eyebrow={`${programLevelLabel[program.level]} · ${termSystemLabel(termSystem)}`}
        title={program.name}
        description={program.description}
      />

      <div className="lg:grid lg:grid-cols-[1fr_12rem] lg:gap-12">
        <div className="space-y-10">
          {terms.map((term) => {
            const slug = termSlug(termSystem, term);
            const termSubjects = program.subjects.filter((subject) => subject.term === term);
            return (
              <section
                key={term}
                id={slug}
                aria-labelledby={`${slug}-heading`}
                className="scroll-mt-24"
              >
                <h2 id={`${slug}-heading`} className="mb-3 text-lg font-medium tracking-[-0.01em]">
                  <Link
                    href={termHref(university.slug, program.slug, termSystem, term)}
                    className="hover:underline hover:underline-offset-4"
                  >
                    {termLabel(termSystem, term)}
                  </Link>
                </h2>
                {termSubjects.length > 0 ? (
                  <SubjectList
                    subjects={termSubjects}
                    hrefFor={(subject) =>
                      subjectHref({
                        kind: "program",
                        university: university.slug,
                        program: program.slug,
                        term: slug,
                        subject: subject.slug,
                      })
                    }
                  />
                ) : (
                  <EmptyLine>No subjects added yet.</EmptyLine>
                )}
              </section>
            );
          })}
        </div>

        <nav aria-label="Jump to" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 font-mono text-xs text-ink-muted">Jump to</p>
            <ul className="space-y-0.5 border-l border-line">
              {terms.map((term) => (
                <li key={term}>
                  <a
                    href={`#${termSlug(termSystem, term)}`}
                    className="-ml-px block border-l border-transparent py-1 pl-3 text-sm text-ink-soft transition-colors hover:border-ink hover:text-ink"
                  >
                    {termLabel(termSystem, term)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </>
  );
}

function ProgramSkeleton() {
  return (
    <>
      <PageHeadingSkeleton />
      <div className="space-y-10" aria-hidden>
        {[0, 1].map((key) => (
          <div key={key}>
            <span className="skeleton mb-3 block h-5 w-28" />
            <SubjectListSkeleton rows={2} />
          </div>
        ))}
      </div>
    </>
  );
}
