import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { universityForm } from "@/components/admin/form-skeletons";
import { AdminPage, AdminSection, DangerZone, detailsSection, PageTitle, StatStrip } from "@/components/admin/page";
import { ButtonSkeleton, FormSkeleton, LinkSkeleton, PageSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { getUniversityForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { universityHref } from "@/lib/catalog/paths";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";
import { isUuid } from "@/lib/list-params";
import { UniversityForm } from "../university-form";
import { DeleteUniversity } from "./delete-university";

export const metadata: Metadata = { title: "University" };

const programsSection = {
  id: "programs",
  title: "Programs",
  description: "Open a program to add its subjects, semester by semester.",
};
const programsMinWidth = 560;

export default function UniversityPage({ params }: PageProps<"/admin/universities/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "Universities", href: "/admin/universities" }, null]}
          meta={3}
          actions={<LinkSkeleton />}
          stats={["Programs", "Subjects"]}
        >
          <AdminSection
            {...programsSection}
            actions={
              <ButtonSkeleton>
                <Plus size={14} aria-hidden />
                Add program
              </ButtonSkeleton>
            }
          >
            <TableSkeleton
              rows={3}
              minWidth={programsMinWidth}
              columns={[
                { label: "Program", bar: "w-56" },
                { label: "Level" },
                { label: "Exams" },
                { label: "Subjects", num: true },
              ]}
            />
          </AdminSection>
          <AdminSection {...detailsSection}>
            <FormSkeleton groups={universityForm} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <UniversityDetail params={params} />
    </Suspense>
  );
}

async function UniversityDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const university = await getUniversityForAdmin(id);
  if (!university) notFound();

  const subjectCount = university.programs.reduce((sum, program) => sum + program.subjectCount, 0);
  const addProgram = (
    <ButtonLink href={`/admin/universities/${university.id}/programs/new` as Route} size="sm">
      <Plus size={14} aria-hidden />
      Add program
    </ButtonLink>
  );

  return (
    <AdminPage crumbs={[{ label: "Universities", href: "/admin/universities" }, { label: university.name }]}>
      <PageTitle
        title={university.name}
        meta={
          <>
            <Badge>University</Badge>
            {university.shortName ? <Badge>{university.shortName}</Badge> : null}
            {university.location ? <Badge>{university.location}</Badge> : null}
          </>
        }
        description={university.description ?? undefined}
        actions={
          <ArrowLink href={universityHref(university.slug)} direction="out">
            View on the site
          </ArrowLink>
        }
      />
      <StatStrip
        items={[
          { label: "Programs", value: university.programs.length },
          { label: "Subjects", value: subjectCount },
        ]}
      />

      <AdminSection {...programsSection} count={university.programs.length} actions={addProgram}>
        {university.programs.length === 0 ? (
          <EmptyState
            title="No programs yet"
            description="Add a program such as BCA, and choose whether its exams are semester-wise or yearly."
            action={addProgram}
          />
        ) : (
          <DataTable minWidth={programsMinWidth}>
            <thead>
              <tr>
                <Th>Program</Th>
                <Th>Level</Th>
                <Th>Exams</Th>
                <NumTh>Subjects</NumTh>
              </tr>
            </thead>
            <tbody>
              {university.programs.map((program) => (
                <Tr key={program.id}>
                  <Td>
                    <Link href={`/admin/programs/${program.id}`} className={rowLinkClasses}>
                      {program.shortName ?? program.name}
                    </Link>
                    {program.shortName ? <span className="ml-2 text-ink-muted">{program.name}</span> : null}
                  </Td>
                  <Td className="text-ink-soft">{programLevelLabel[program.level]}</Td>
                  <Td className="text-ink-soft">
                    {termSystemLabel(program.termSystem)} · {program.termCount}
                  </Td>
                  <NumTd>{program.subjectCount}</NumTd>
                </Tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </AdminSection>

      <AdminSection {...detailsSection}>
        <UniversityForm university={university} />
      </AdminSection>

      <DangerZone
        title="Delete university"
        description="Only possible once its programs are deleted, so no papers are lost by accident."
      >
        <DeleteUniversity id={university.id} name={university.name} />
      </DangerZone>
    </AdminPage>
  );
}
