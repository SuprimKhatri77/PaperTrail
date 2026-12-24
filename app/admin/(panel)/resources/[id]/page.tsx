import { ArrowSquareOut, FilePdf, ImageSquare } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { resourceFields } from "@/components/admin/form-skeletons";
import { AdminPage, AdminSection, DangerZone, detailsSection, PageTitle, StatStrip } from "@/components/admin/page";
import { ButtonSkeleton, FormSkeleton, LinkSkeleton, PageSkeleton, RowsSkeleton } from "@/components/admin/skeletons";
import { shortDate } from "@/components/admin/list";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Badge } from "@/components/ui/badge";
import { resourceContextLabel } from "@/lib/admin/format";
import { getResourceForAdmin } from "@/lib/admin/resource-queries";
import { requireAdmin } from "@/lib/auth/session";
import { resourceHref, subjectHref, subjectPathOf } from "@/lib/catalog/paths";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { isUuid } from "@/lib/list-params";
import { DeleteResource, PublishToggle } from "./resource-actions";
import { ResourceEditForm } from "./resource-edit-form";

export const metadata: Metadata = { title: "Paper or note" };

const filesSection = { id: "files", title: "Files", description: "To replace files, delete this and upload again." };

export default function ResourcePage({ params }: PageProps<"/admin/resources/[id]">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton
          crumbs={[{ label: "Papers and notes", href: "/admin/resources" }, null, null]}
          meta={3}
          actions={
            <>
              <span className="mr-3">
                <LinkSkeleton />
              </span>
              <ButtonSkeleton variant="secondary">Move to drafts</ButtonSkeleton>
            </>
          }
          stats={["Views", "Downloads", "Files", "Published"]}
        >
          <AdminSection {...filesSection}>
            <RowsSkeleton rows={1} />
          </AdminSection>
          <AdminSection {...detailsSection}>
            <FormSkeleton groups={resourceFields()} aside={["Preview", "Good to know"]} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <ResourceDetail params={params} />
    </Suspense>
  );
}

async function ResourceDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const resource = await getResourceForAdmin(id);
  if (!resource) notFound();

  const path = subjectPathOf(resource.context);
  const publicHref = path && resource.status === "published" ? resourceHref(path, resource.slug) : null;
  const subjectAdminHref = `/admin/subjects/${resource.subjectId}` as Route;

  return (
    <AdminPage
      crumbs={[
        { label: "Papers and notes", href: "/admin/resources" },
        { label: resource.context.subject.name, href: subjectAdminHref },
        { label: resource.title },
      ]}
    >
      <PageTitle
        title={resource.title}
        meta={
          <>
            <StatusBadge status={resource.status} />
            <Badge>{resourceKindLabel[resource.kind]}</Badge>
            <Link
              href={subjectAdminHref}
              className="text-[13px] text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              {resourceContextLabel(resource.context)}
            </Link>
          </>
        }
        actions={
          <>
            {publicHref ? (
              <ArrowLink href={publicHref} direction="out" className="mr-3">
                View on the site
              </ArrowLink>
            ) : null}
            <PublishToggle id={resource.id} status={resource.status} />
          </>
        }
      />
      <StatStrip
        items={[
          { label: "Views", value: resource.viewCount.toLocaleString("en") },
          { label: "Downloads", value: resource.downloadCount.toLocaleString("en") },
          { label: "Files", value: resource.files.length },
          {
            label: resource.status === "published" ? "Published" : "Created",
            value: shortDate(resource.publishedAt ?? resource.createdAt),
          },
        ]}
      />

      <AdminSection {...filesSection} count={resource.files.length}>
        <ol>
          {resource.files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              {file.kind === "pdf" ? (
                <FilePdf size={18} className="shrink-0 text-ink-muted" aria-hidden />
              ) : (
                <ImageSquare size={18} className="shrink-0 text-ink-muted" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{file.name}</span>
              <span className="tabular shrink-0 font-mono text-[11px] text-ink-muted">
                {resource.files.length > 1 ? `page ${file.position + 1} · ` : ""}
                {formatFileSize(file.sizeBytes)}
              </span>
              <a
                href={file.url}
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

      <AdminSection {...detailsSection}>
        <ResourceEditForm
          resource={{
            id: resource.id,
            subjectId: resource.subjectId,
            slug: resource.slug,
            status: resource.status,
            kind: resource.kind,
            title: resource.title,
            year: resource.year,
            yearFrom: resource.yearFrom,
            examLabel: resource.examLabel,
            unitNumber: resource.unitNumber,
            unitTitle: resource.unitTitle,
            description: resource.description,
          }}
          place={resourceContextLabel(resource.context)}
          subjectPath={path ? subjectHref(path) : ""}
        />
      </AdminSection>

      <DangerZone
        title="Delete"
        description="Removes this paper or note and its files from storage. This cannot be undone."
      >
        <DeleteResource id={resource.id} subjectId={resource.subjectId} />
      </DangerZone>
    </AdminPage>
  );
}
