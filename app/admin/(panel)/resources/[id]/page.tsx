import { ArrowSquareOut, FilePdf, ImageSquare } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { AdminPage, PageHeaderSkeleton } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { resourceContextLabel } from "@/lib/admin/format";
import { getResourceForAdmin } from "@/lib/admin/resource-queries";
import { requireAdmin } from "@/lib/auth/session";
import { formatFileSize } from "@/lib/catalog/resources";
import { ResourceActions } from "./resource-actions";
import { ResourceEditForm } from "./resource-edit-form";

export const metadata: Metadata = { title: "Paper or note" };

export default function ResourcePage({ params }: PageProps<"/admin/resources/[id]">) {
  return (
    <AdminPage>
      <Suspense fallback={<PageHeaderSkeleton />}>
        <ResourceDetail params={params} />
      </Suspense>
    </AdminPage>
  );
}

async function ResourceDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const resource = await getResourceForAdmin(id);
  if (!resource) notFound();

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Papers and notes", href: "/admin/resources" },
          { label: resource.context.subject.name, href: `/admin/subjects/${resource.subjectId}` },
          { label: resource.title },
        ]}
      />
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-medium tracking-[-0.02em]">{resource.title}</h1>
            <StatusBadge status={resource.status} />
          </div>
          <p className="mt-1.5 text-[15px] text-ink-soft">{resourceContextLabel(resource.context)}</p>
        </div>
        <ResourceActions id={resource.id} status={resource.status} subjectId={resource.subjectId} />
      </div>

      <section aria-labelledby="files-heading" className="mb-12">
        <h2 id="files-heading" className="mb-3 text-[15px] font-medium">
          Files
        </h2>
        <ol className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
          {resource.files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-4 py-3">
              {file.kind === "pdf" ? (
                <FilePdf size={18} className="text-ink-muted" aria-hidden />
              ) : (
                <ImageSquare size={18} className="text-ink-muted" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <span className="font-mono text-xs text-ink-muted">
                {resource.files.length > 1 ? `page ${file.position + 1} · ` : ""}
                {formatFileSize(file.sizeBytes)}
              </span>
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink"
              >
                Open
                <ArrowSquareOut size={13} aria-hidden />
              </a>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-ink-muted">To replace files, delete this and upload again.</p>
      </section>

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-[15px] font-medium">
          Details
        </h2>
        <ResourceEditForm
          resource={{
            id: resource.id,
            subjectId: resource.subjectId,
            status: resource.status,
            kind: resource.kind,
            title: resource.title,
            year: resource.year,
            examLabel: resource.examLabel,
            unitNumber: resource.unitNumber,
            unitTitle: resource.unitTitle,
            description: resource.description,
          }}
        />
      </section>
    </>
  );
}
