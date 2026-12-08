import type { Route } from "next";
import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getProgramForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { termLabel, termNumbers } from "@/lib/catalog/terms";
import { ProgramForm } from "../program-form";
import { DeleteProgram } from "./delete-program";

export const metadata: Metadata = { title: "Program" };

export default function ProgramPage({ params }: PageProps<"/admin/programs/[id]">) {
  return (
    <AdminPage>
      <Suspense fallback={<ProgramSkeleton />}>
        <ProgramDetail params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function ProgramDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const program = await getProgramForAdmin(id);
  if (!program) notFound();

  const { university } = program;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Universities", href: "/admin/universities" },
          { label: university.name, href: `/admin/universities/${university.id}` },
          { label: program.shortName ?? program.name },
        ]}
      />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{program.name}</h1>
        <DeleteProgram id={program.id} name={program.name} universityId={university.id} />
      </div>

      <section aria-labelledby="subjects-heading" className="mb-12">
        <h2 id="subjects-heading" className="mb-3 text-[15px] font-medium">
          Subjects
        </h2>
        <div className="grid gap-4">
          {termNumbers(program.termCount).map((term) => {
            const termSubjects = program.subjects.filter((subject) => subject.term === term);
            return (
              <div key={term} className="rounded-lg border border-line bg-surface-raised shadow-sm">
                <div className="flex items-center justify-between gap-4 border-b border-line bg-paper px-4 py-2 rounded-t-lg">
                  <h3 className="text-[13px] font-medium text-ink-soft">{termLabel(program.termSystem, term)}</h3>
                  <ButtonLink href={`/admin/programs/${program.id}/subjects/new?term=${term}` as Route} variant="ghost" size="sm">
                    <Plus size={14} aria-hidden />
                    Add subject
                  </ButtonLink>
                </div>
                {termSubjects.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-ink-muted">No subjects yet</p>
                ) : (
                  <ul>
                    {termSubjects.map((subject) => (
                      <li
                        key={subject.id}
                        className="relative flex items-center gap-4 border-b border-line px-4 py-3 text-sm transition-colors last:border-b-0 hover:bg-paper"
                      >
                        <Link
                          href={`/admin/subjects/${subject.id}`}
                          className="font-medium after:absolute after:inset-0 after:content-['']"
                        >
                          {subject.name}
                        </Link>
                        {subject.code ? <span className="font-mono text-xs text-ink-muted">{subject.code}</span> : null}
                        <span className="ml-auto font-mono tabular text-ink-soft">{subject.resourceCount}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-[15px] font-medium">
          Details
        </h2>
        <ProgramForm university={{ id: university.id, slug: university.slug }} program={program} />
      </section>
    </>
  );
}

function ProgramSkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
