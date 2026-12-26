import { ArrowSquareOut, FilePdf, ImageSquare } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { resourceFields } from "@/components/admin/form-skeletons";
import { shortDate } from "@/components/admin/list";
import { AdminPage, AdminSection, DangerZone, PageTitle, StatStrip } from "@/components/admin/page";
import { FormSkeleton, PageSkeleton, RowsSkeleton } from "@/components/admin/skeletons";
import { senderLabel, submissionYearLabel } from "@/components/admin/submissions/submission-list";
import { Badge } from "@/components/ui/badge";
import { resourceContextLabel } from "@/lib/admin/format";
import { getSubmissionForAdmin } from "@/lib/admin/submission-queries";
import { requireAdmin } from "@/lib/auth/session";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { isUuid } from "@/lib/list-params";
import { adminFileHref } from "@/lib/storage/server";
import { ApproveForm } from "./approve-form";
import { RejectSubmission } from "./reject-submission";

export const metadata: Metadata = { title: "Submission" };

const crumbs = [{ label: "Submissions", href: "/admin/submissions" as Route }];
const filesSection = {
  id: "files",
  title: "Files",
  description: "Open each one: is it readable, and for this subject?",
};
const approveSection = {
  id: "approve",
  title: "Approve",
  description: "Fix anything the student got wrong, then publish. It goes on the subject page straight away.",
};

export default function SubmissionPage({ params }: PageProps<"/admin/submissions/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={[...crumbs, null]} meta={3} stats={["Files", "Size", "From", "Sent"]}>
          <AdminSection {...filesSection}>
            <RowsSkeleton rows={1} />
          </AdminSection>
          <AdminSection {...approveSection}>
            <FormSkeleton groups={resourceFields(2)} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <SubmissionDetail params={params} />
    </Suspense>
  );
}

async function SubmissionDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const submission = await getSubmissionForAdmin(id);
  if (!submission) notFound();

  // Signed links: a student's files aren't on the public files domain until they're approved.
  const hrefs = await Promise.all(submission.files.map((file) => adminFileHref(file)));
  const place = resourceContextLabel(submission.context);
  const title = `${resourceKindLabel[submission.kind]} for ${submission.context.subject.name}`;

  return (
    <AdminPage crumbs={[...crumbs, { label: title }]}>
      <PageTitle
        title={title}
        meta={
          <>
            <Badge>Waiting for review</Badge>
            <Badge mono>{submissionYearLabel(submission)}</Badge>
            <Link
              href={`/admin/subjects/${submission.subjectId}` as Route}
              className="text-[13px] text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              {place}
            </Link>
          </>
        }
      />
      <StatStrip
        items={[
          { label: "Files", value: submission.files.length },
          { label: "Size", value: formatFileSize(submission.totalBytes) },
          {
            label: "From",
            value: submission.submitterEmail ? (
              <a
                href={`mailto:${submission.submitterEmail}`}
                className="underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
                title={submission.submitterEmail}
              >
                {senderLabel(submission)}
              </a>
            ) : (
              senderLabel(submission)
            ),
          },
          { label: "Sent", value: shortDate(submission.createdAt) },
        ]}
      />

      <AdminSection {...filesSection} count={submission.files.length}>
        <ol>
          {submission.files.map((file, index) => (
            <li key={file.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              {file.kind === "pdf" ? (
                <FilePdf size={18} className="shrink-0 text-ink-muted" aria-hidden />
              ) : (
                <ImageSquare size={18} className="shrink-0 text-ink-muted" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{file.name}</span>
              <span className="tabular shrink-0 font-mono text-[11px] text-ink-muted">
                {submission.files.length > 1 ? `page ${file.position + 1} · ` : ""}
                {formatFileSize(file.sizeBytes)}
              </span>
              <a
                href={hrefs[index]}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex shrink-0 items-center gap-1 text-[13px] text-ink-soft hover:text-ink"
              >
                <span className="underline decoration-ink/25 underline-offset-4 group-hover:decoration-transparent">
                  Open
                </span>
                <ArrowSquareOut
                  size={12}
                  aria-hidden
                  className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </a>
            </li>
          ))}
        </ol>
      </AdminSection>

      <AdminSection {...approveSection}>
        <ApproveForm
          place={place}
          submission={{
            id: submission.id,
            subjectId: submission.subjectId,
            kind: submission.kind,
            year: submission.year,
            examLabel: submission.examLabel,
          }}
        />
      </AdminSection>

      <DangerZone
        title="Reject"
        description="Blurry, wrong subject or already on the site? Rejecting deletes it and its files from storage. The student isn't told."
      >
        <RejectSubmission id={submission.id} />
      </DangerZone>
    </AdminPage>
  );
}
