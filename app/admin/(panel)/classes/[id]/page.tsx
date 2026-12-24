import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { classForm } from "@/components/admin/form-skeletons";
import { AdminPage, AdminSection, DangerZone, detailsSection, PageTitle, StatStrip } from "@/components/admin/page";
import { ButtonSkeleton, FormSkeleton, LinkSkeleton, PageSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { getSchoolClassForAdmin } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth/session";
import { classHref } from "@/lib/catalog/paths";
import { isUuid } from "@/lib/list-params";
import { ClassForm } from "../class-form";
import { ClassStreams } from "./class-streams";
import { DeleteClass } from "./delete-class";

export const metadata: Metadata = { title: "School class" };

export default function ClassPage({ params }: PageProps<"/admin/classes/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "School classes", href: "/admin/classes" }, null]}
          meta={2}
          actions={<LinkSkeleton />}
          stats={["Subjects", "Papers and notes"]}
        >
          <AdminSection
            id="subjects"
            title="Subjects"
            actions={
              <ButtonSkeleton>
                <Plus size={14} aria-hidden />
                Add subject
              </ButtonSkeleton>
            }
          >
            <TableSkeleton
              rows={6}
              columns={[
                { label: "Subject", bar: "w-40" },
                { label: "Code", bar: "w-16" },
                { label: "Papers and notes", num: true },
              ]}
            />
          </AdminSection>
          <AdminSection id="streams" title="Streams">
            <TableSkeleton
              rows={2}
              columns={[
                { label: "Stream", bar: "w-32" },
                { label: "Subjects", num: true },
              ]}
            />
          </AdminSection>
          <AdminSection {...detailsSection}>
            <FormSkeleton groups={classForm} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <ClassDetail params={params} />
    </Suspense>
  );
}

async function ClassDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const schoolClass = await getSchoolClassForAdmin(id);
  if (!schoolClass) notFound();

  const uploads = schoolClass.subjects.reduce((sum, subject) => sum + subject.resourceCount, 0);
  const hasStreams = schoolClass.streams.length > 0;
  const addSubject = (
    <ButtonLink href={`/admin/classes/${schoolClass.id}/subjects/new` as Route} size="sm">
      <Plus size={14} aria-hidden />
      Add subject
    </ButtonLink>
  );

  return (
    <AdminPage crumbs={[{ label: "School classes", href: "/admin/classes" }, { label: schoolClass.name }]}>
      <PageTitle
        title={schoolClass.name}
        meta={
          <>
            <Badge>School class</Badge>
            <Badge>Grade {schoolClass.grade}</Badge>
          </>
        }
        description={schoolClass.description ?? undefined}
        actions={
          <ArrowLink href={classHref(schoolClass.slug)} direction="out">
            View on the site
          </ArrowLink>
        }
      />
      <StatStrip
        items={[
          { label: "Subjects", value: schoolClass.subjects.length },
          { label: "Papers and notes", value: uploads },
        ]}
      />

      <AdminSection id="subjects" title="Subjects" count={schoolClass.subjects.length} actions={addSubject}>
        {schoolClass.subjects.length === 0 ? (
          <EmptyState
            title="No subjects yet"
            description="Add a subject such as Science, then upload its papers."
            action={addSubject}
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Subject</Th>
                <Th>Code</Th>
                {hasStreams ? <Th>Streams</Th> : null}
                <NumTh>Papers and notes</NumTh>
              </tr>
            </thead>
            <tbody>
              {schoolClass.subjects.map((subject) => (
                <Tr key={subject.id}>
                  <Td>
                    <Link href={`/admin/subjects/${subject.id}`} className={rowLinkClasses}>
                      {subject.name}
                    </Link>
                  </Td>
                  <Td className="font-mono text-[11px] text-ink-muted">{subject.code ?? "—"}</Td>
                  {hasStreams ? (
                    <Td className={subject.streams.length ? "text-ink-soft" : "text-ink-muted"}>
                      {subject.streams.length ? subject.streams.join(", ") : "Common"}
                    </Td>
                  ) : null}
                  <NumTd>{subject.resourceCount}</NumTd>
                </Tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </AdminSection>

      <AdminSection id="streams" title="Streams" count={schoolClass.streams.length}>
        <ClassStreams classId={schoolClass.id} streams={schoolClass.streams} />
      </AdminSection>

      <AdminSection {...detailsSection}>
        <ClassForm schoolClass={schoolClass} />
      </AdminSection>

      <DangerZone
        title="Delete class"
        description="Only possible once its subjects are deleted, so no papers are lost by accident."
      >
        <DeleteClass id={schoolClass.id} name={schoolClass.name} />
      </DangerZone>
    </AdminPage>
  );
}
