import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { programForm } from "@/components/admin/form-skeletons";
import { AdminPage, AdminSection, DangerZone, detailsSection, PageTitle, StatStrip } from "@/components/admin/page";
import { Bone, FormSkeleton, LinkSkeleton, PageSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { getProgramForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { programHref } from "@/lib/catalog/paths";
import { programLevelLabel, termLabel, termNumbers, termSystemLabel } from "@/lib/catalog/terms";
import { isUuid } from "@/lib/list-params";
import { ProgramForm } from "../program-form";
import { DeleteProgram } from "./delete-program";

export const metadata: Metadata = { title: "Program" };

export default function ProgramPage({ params }: PageProps<"/admin/programs/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "Programs", href: "/admin/programs" }, null, null]}
          meta={3}
          actions={<LinkSkeleton />}
          stats={["Semesters", "Subjects", "Papers and notes"]}
        >
          <AdminSection id="subjects" title="Subjects" description={<Bone className="h-2.5 w-80" />}>
            <TableSkeleton
              rows={8}
              groupEvery={1}
              columns={[
                { label: "Subject", bar: "w-48" },
                { label: "Code", bar: "w-16" },
                { label: "Papers and notes", num: true },
              ]}
            />
          </AdminSection>
          <AdminSection {...detailsSection}>
            <FormSkeleton groups={programForm} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <ProgramDetail params={params} />
    </Suspense>
  );
}

async function ProgramDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const program = await getProgramForAdmin(id);
  if (!program) notFound();

  const { university } = program;
  const uploads = program.subjects.reduce((sum, subject) => sum + subject.resourceCount, 0);
  const addHref = (term: number) => `/admin/programs/${program.id}/subjects/new?term=${term}` as Route;

  return (
    <AdminPage
      crumbs={[
        { label: "Programs", href: "/admin/programs" },
        { label: university.name, href: `/admin/universities/${university.id}` },
        { label: program.shortName ?? program.name },
      ]}
    >
      <PageTitle
        title={program.name}
        meta={
          <>
            <Badge>{programLevelLabel[program.level]}</Badge>
            <Badge>{termSystemLabel(program.termSystem)}</Badge>
            <Link
              href={`/admin/universities/${university.id}`}
              className="text-[13px] text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink"
            >
              {university.name}
            </Link>
          </>
        }
        description={program.description ?? undefined}
        actions={
          <ArrowLink href={programHref(university.slug, program.slug)} direction="out">
            View on the site
          </ArrowLink>
        }
      />
      <StatStrip
        items={[
          { label: program.termSystem === "annual" ? "Years" : "Semesters", value: program.termCount },
          { label: "Subjects", value: program.subjects.length },
          { label: "Papers and notes", value: uploads },
        ]}
      />

      <AdminSection
        id="subjects"
        title="Subjects"
        count={program.subjects.length}
        description={`Grouped by ${program.termSystem === "annual" ? "year" : "semester"}. Add a subject under the one it's taught in.`}
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Subject</Th>
              <Th>Code</Th>
              <NumTh>Papers and notes</NumTh>
            </tr>
          </thead>
          {termNumbers(program.termCount).map((term) => {
            const termSubjects = program.subjects.filter((subject) => subject.term === term);
            return (
              <tbody key={term}>
                <tr>
                  <td colSpan={3} className="h-10 border-b border-line bg-sunken/50 px-4 text-xs">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-[11px] text-ink-muted">
                        {termLabel(program.termSystem, term)}
                        <span className="ml-2 text-ink-faint">{termSubjects.length}</span>
                      </span>
                      <Link
                        href={addHref(term)}
                        className="group inline-flex items-center gap-1 text-[12px] text-ink-soft hover:text-ink"
                      >
                        <Plus size={11} aria-hidden className="transition-transform group-hover:rotate-90" />
                        <span className="underline decoration-ink/25 underline-offset-4 group-hover:decoration-ink">
                          Add subject
                        </span>
                      </Link>
                    </div>
                  </td>
                </tr>
                {termSubjects.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="h-10 border-b border-line px-4 text-[13px] text-ink-faint">
                      No subjects yet
                    </td>
                  </tr>
                ) : (
                  termSubjects.map((subject) => (
                    <Tr key={subject.id}>
                      <Td>
                        <Link href={`/admin/subjects/${subject.id}`} className={rowLinkClasses}>
                          {subject.name}
                        </Link>
                      </Td>
                      <Td className="font-mono text-[11px] text-ink-muted">{subject.code ?? "—"}</Td>
                      <NumTd>{subject.resourceCount}</NumTd>
                    </Tr>
                  ))
                )}
              </tbody>
            );
          })}
        </DataTable>
      </AdminSection>

      <AdminSection {...detailsSection}>
        <ProgramForm
          university={{ id: university.id, slug: university.slug, name: university.name }}
          program={program}
        />
      </AdminSection>

      <DangerZone
        title="Delete program"
        description="Only possible once its subjects are deleted, so no papers are lost by accident."
      >
        <DeleteProgram id={program.id} name={program.name} universityId={university.id} />
      </DangerZone>
    </AdminPage>
  );
}
