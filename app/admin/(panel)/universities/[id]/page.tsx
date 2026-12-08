import type { Route } from "next";
import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { DataTable, EmptyState, Td, Th, Tr } from "@/components/admin/data-table";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { getUniversityForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";
import { DeleteUniversity } from "./delete-university";
import { UniversityForm } from "../university-form";

export const metadata: Metadata = { title: "University" };

export default function UniversityPage({ params }: PageProps<"/admin/universities/[id]">) {
  return (
    <AdminPage>
      <Suspense fallback={<UniversitySkeleton />}>
        <UniversityDetail params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function UniversityDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const university = await getUniversityForAdmin(id);
  if (!university) notFound();

  return (
    <>
      <Breadcrumbs items={[{ label: "Universities", href: "/admin/universities" }, { label: university.name }]} />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{university.name}</h1>
        <DeleteUniversity id={university.id} name={university.name} />
      </div>

      <section aria-labelledby="programs-heading" className="mb-12">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="programs-heading" className="text-[15px] font-medium">
            Programs
          </h2>
          <ButtonLink href={`/admin/universities/${university.id}/programs/new` as Route} variant="secondary" size="sm">
            <Plus size={14} aria-hidden />
            Add program
          </ButtonLink>
        </div>
        {university.programs.length === 0 ? (
          <EmptyState
            title="No programs yet"
            description="Add a program such as BCA, and choose whether its exams are semester-wise or yearly."
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Program</Th>
                <Th>Level</Th>
                <Th>Exams</Th>
                <Th className="text-right">Subjects</Th>
              </tr>
            </thead>
            <tbody>
              {university.programs.map((program) => (
                <Tr key={program.id}>
                  <Td>
                    <Link
                      href={`/admin/programs/${program.id}`}
                      className="font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {program.shortName ?? program.name}
                    </Link>
                    {program.shortName ? <span className="ml-2 text-ink-soft">{program.name}</span> : null}
                  </Td>
                  <Td className="text-ink-soft">{programLevelLabel[program.level]}</Td>
                  <Td className="text-ink-soft">
                    {termSystemLabel(program.termSystem)} · {program.termCount}
                  </Td>
                  <Td className="text-right font-mono tabular text-ink-soft">{program.subjectCount}</Td>
                </Tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </section>

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-[15px] font-medium">
          Details
        </h2>
        <UniversityForm university={university} />
      </section>
    </>
  );
}

function UniversitySkeleton() {
  return (
    <div aria-hidden>
      <span className="skeleton mb-4 block h-3.5 w-40" />
      <PageHeaderSkeleton />
      <span className="skeleton block h-40 rounded-lg" />
    </div>
  );
}
