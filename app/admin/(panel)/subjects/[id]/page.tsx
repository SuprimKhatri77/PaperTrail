import { Plus } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { subjectForm } from "@/components/admin/form-skeletons";
import { AdminPage, AdminSection, DangerZone, detailsSection, PageTitle } from "@/components/admin/page";
import {
  readResourceListParams,
  ResourceList,
  resourceFilters,
  resourceListColumns,
} from "@/components/admin/resources/resource-list";
import {
  ButtonSkeleton,
  FormSkeleton,
  LinkSkeleton,
  PageSkeleton,
  TableSkeleton,
  ToolbarSkeleton,
} from "@/components/admin/skeletons";
import { ResourceOrder } from "@/components/admin/resources/resource-order";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import type { Crumb } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { getSubjectForAdmin } from "@/lib/admin/queries";
import { listSubjectQuestionsForAdmin } from "@/lib/admin/questions";
import { listResourceOrder, listResourcesForAdmin } from "@/lib/admin/resource-queries";
import { requireAdmin } from "@/lib/auth/session";
import { subjectHref } from "@/lib/catalog/paths";
import { termLabel, termSlug } from "@/lib/catalog/terms";
import { isUuid, type SearchParams } from "@/lib/list-params";
import { SubjectForm, type SubjectParent } from "../subject-form";
import { DeleteSubject } from "./delete-subject";
import { QuestionReview } from "./question-review";

export const metadata: Metadata = { title: "Subject" };

const uploadsSection = {
  id: "uploads",
  title: "Papers and notes",
  description: "Drafts included. Open one to publish it, change its details or delete it.",
};
const uploadsSearch = "Search this subject";
const questionsSection = {
  id: "questions",
  title: "Questions",
  description:
    "Drafted by your agent from the papers and the syllabus. Tick the right ones and publish them; open one to edit it. When the agent saves again, it replaces the drafts, not the published ones.",
};

const questionColumns = [
  { label: "", bar: "w-3" },
  { label: "Question", bar: "w-72" },
  { label: "Topic", bar: "w-32" },
  { label: "Marks", num: true, bar: "w-4" },
  { label: "Asked in", bar: "w-24" },
  { label: "Status", bar: "w-14" },
];

export default function SubjectPage({ params, searchParams }: PageProps<"/admin/subjects/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "Subjects", href: "/admin/subjects" }, null, null]}
          meta={3}
          actions={<LinkSkeleton />}
        >
          <AdminSection
            {...uploadsSection}
            actions={
              <>
                <ButtonSkeleton variant="secondary">Bulk upload</ButtonSkeleton>
                <ButtonSkeleton>
                  <Plus size={14} aria-hidden />
                  Upload
                </ButtonSkeleton>
              </>
            }
          >
            <ToolbarSkeleton placeholder={uploadsSearch} filters={["Status", "Type"]} />
            <TableSkeleton rows={8} minWidth={560} columns={resourceListColumns(false)} />
          </AdminSection>
          <AdminSection {...questionsSection}>
            <TableSkeleton rows={6} minWidth={720} columns={questionColumns} />
          </AdminSection>
          <AdminSection {...detailsSection}>
            <FormSkeleton groups={subjectForm(true)} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <SubjectDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SubjectDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const filters = readResourceListParams(query);
  const [subject, uploads, order, questions] = await Promise.all([
    getSubjectForAdmin(id),
    listResourcesForAdmin({ ...filters, subjectId: id }),
    listResourceOrder(id),
    listSubjectQuestionsForAdmin(id),
  ]);
  const ordered = order.question_paper.length + order.note.length + order.syllabus.length;
  if (!subject) notFound();

  const { parent } = subject;
  const pathname = `/admin/subjects/${subject.id}`;
  let crumbs: Crumb[];
  let backHref: string;
  let formParent: SubjectParent;
  let place: React.ReactNode;
  let publicHref: Route;

  if (parent.kind === "program") {
    const { program, university } = parent;
    backHref = `/admin/programs/${program.id}`;
    const term = termLabel(program.termSystem, subject.term ?? 1);
    crumbs = [
      { label: "Subjects", href: "/admin/subjects" },
      { label: program.shortName ?? program.name, href: backHref },
      { label: subject.name },
    ];
    formParent = {
      kind: "program",
      programId: program.id,
      urlPrefix: `/u/${university.slug}/${program.slug}/`,
      termSystem: program.termSystem,
      termCount: program.termCount,
      place: [university.name, program.shortName ?? program.name],
    };
    place = (
      <>
        <PlaceLink href={`/admin/universities/${university.id}`}>{university.name}</PlaceLink>
        <PlaceLink href={backHref}>{program.shortName ?? program.name}</PlaceLink>
        <Badge>{term}</Badge>
      </>
    );
    publicHref = subjectHref({
      kind: "program",
      university: university.slug,
      program: program.slug,
      term: termSlug(program.termSystem, subject.term ?? 1),
      subject: subject.slug,
    });
  } else {
    const { schoolClass } = parent;
    backHref = `/admin/classes/${schoolClass.id}`;
    crumbs = [
      { label: "Subjects", href: "/admin/subjects" },
      { label: schoolClass.name, href: backHref },
      { label: subject.name },
    ];
    formParent = {
      kind: "class",
      classId: schoolClass.id,
      urlPrefix: `/class/${schoolClass.slug}/`,
      place: [schoolClass.name],
      streams: subject.streams,
    };
    place = (
      <>
        <PlaceLink href={backHref}>{schoolClass.name}</PlaceLink>
        {subject.streams
          .filter((stream) => subject.streamIds.includes(stream.id))
          .map((stream) => (
            <Badge key={stream.id}>{stream.name}</Badge>
          ))}
        {subject.streams.length > 0 && subject.streamIds.length === 0 ? <Badge>Common to all streams</Badge> : null}
      </>
    );
    publicHref = subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug });
  }

  const upload = (
    <>
      <ButtonLink href={`/admin/resources/bulk?subject=${subject.id}` as Route} size="sm" variant="secondary">
        Bulk upload
      </ButtonLink>
      <ButtonLink href={`/admin/resources/new?subject=${subject.id}` as Route} size="sm" shortcut="U">
        <Plus size={14} aria-hidden />
        Upload
      </ButtonLink>
    </>
  );

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle
        title={subject.name}
        meta={
          <>
            {subject.code ? <Badge mono>{subject.code}</Badge> : null}
            {place}
          </>
        }
        description={subject.description ?? undefined}
        actions={
          <ArrowLink href={publicHref} direction="out">
            View on the site
          </ArrowLink>
        }
      />

      <AdminSection {...uploadsSection} count={uploads.total} actions={upload}>
        <ListToolbar
          params={query}
          total={uploads.total}
          noun={["paper or note", "papers and notes"]}
          placeholder={uploadsSearch}
          filters={resourceFilters}
        />
        <ResourceList
          rows={uploads.rows}
          pathname={pathname}
          filtered={Boolean(filters.q || filters.status || filters.kind)}
          showPlace={false}
          uploadHref={`/admin/resources/new?subject=${subject.id}` as Route}
        />
        <Pagination
          pathname={pathname}
          params={query}
          page={filters.page}
          total={uploads.total}
          className="border-b-0"
        />
      </AdminSection>

      <AdminSection {...questionsSection} count={questions.length}>
        <QuestionReview subjectId={subject.id} questions={questions} />
      </AdminSection>

      {ordered ? (
        <AdminSection
          id="order"
          title="Order on the site"
          description="What shows first on the subject's page, for papers, notes and syllabi separately. Drafts take their place once published."
        >
          <ResourceOrder subjectId={subject.id} rows={order} />
        </AdminSection>
      ) : null}

      <AdminSection {...detailsSection}>
        <SubjectForm parent={formParent} subject={subject} />
      </AdminSection>

      <DangerZone
        title="Delete subject"
        description="Only possible once its papers and notes are deleted, so nothing is lost by accident."
      >
        <DeleteSubject id={subject.id} name={subject.name} backHref={backHref} />
      </DangerZone>
    </AdminPage>
  );
}

function PlaceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href as Route}
      className="text-[13px] text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
    >
      {children}
    </Link>
  );
}
