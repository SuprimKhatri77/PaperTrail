import { ArrowSquareOut, CaretRight } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeading, PageHeadingSkeleton, SitePage } from "@/components/site/page";
import { EmptyLine } from "@/components/site/subject-list";
import { buttonClasses } from "@/components/ui/button";
import { programHref, universitiesHref } from "@/lib/catalog/paths";
import { getUniversity } from "@/lib/catalog/queries";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";

export async function generateMetadata({
  params,
}: PageProps<"/u/[university]">): Promise<Metadata> {
  const { university: slug } = await params;
  const university = await getUniversity(slug);
  if (!university) notFound();
  const names = university.programs.map((program) => program.shortName ?? program.name);
  return {
    title: university.name,
    description: names.length
      ? `Question papers and notes for ${names.slice(0, 6).join(", ")} and more at ${university.name}.`
      : `Question papers and notes at ${university.name}.`,
  };
}

export default function UniversityPage({ params }: PageProps<"/u/[university]">) {
  return (
    <SitePage>
      <Suspense fallback={<UniversitySkeleton />}>
        <UniversityDetail params={params} />
      </Suspense>
    </SitePage>
  );
}

async function UniversityDetail({ params }: { params: PageProps<"/u/[university]">["params"] }) {
  const { university: slug } = await params;
  const university = await getUniversity(slug);
  if (!university) notFound();

  const levels = [...new Set(university.programs.map((program) => program.level))];

  return (
    <>
      <PageHeading
        crumbs={[{ label: "Universities", href: universitiesHref }, { label: university.name }]}
        eyebrow={university.location}
        title={university.name}
        description={university.description}
        actions={
          university.website ? (
            <a
              href={university.website}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({ variant: "secondary" })}
            >
              Official website
              <ArrowSquareOut size={16} aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null
        }
      />

      {levels.length === 0 ? (
        <EmptyLine>No programs have been added for this university yet.</EmptyLine>
      ) : (
        <div className="space-y-10">
          {levels.map((level) => (
            <section key={level} aria-labelledby={`level-${level}`}>
              <h2 id={`level-${level}`} className="mb-4 text-lg font-medium tracking-[-0.01em]">
                {programLevelLabel[level]}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {university.programs
                  .filter((program) => program.level === level)
                  .map((program) => (
                    <li key={program.id}>
                      <Link
                        href={programHref(university.slug, program.slug)}
                        className="group flex h-full items-start gap-3 rounded-lg border border-line bg-surface-raised p-4 shadow-sm transition-colors hover:bg-sunken"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium text-ink">
                            {program.name}
                          </span>
                          {program.shortName ? (
                            <span className="mt-0.5 block font-mono text-xs text-ink-muted">
                              {program.shortName}
                            </span>
                          ) : null}
                          <span className="mt-3 block text-[13px] text-ink-soft">
                            {termSystemLabel(program.termSystem)}
                            {" · "}
                            <span className="tabular">
                              {program.termCount}{" "}
                              {program.termSystem === "semester" ? "semesters" : "years"}
                            </span>
                          </span>
                        </span>
                        <CaretRight
                          size={14}
                          className="mt-1 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function UniversitySkeleton() {
  return (
    <>
      <PageHeadingSkeleton />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {[0, 1, 2].map((key) => (
          <div key={key} className="rounded-lg border border-line bg-surface-raised p-4">
            <span className="skeleton block h-4 w-40" />
            <span className="skeleton mt-2 block h-3 w-16" />
            <span className="skeleton mt-5 block h-3 w-32" />
          </div>
        ))}
      </div>
    </>
  );
}
