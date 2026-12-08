import Link from "next/link";

import { CopyLinkButton } from "@/components/site/copy-link-button";
import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { PageBody, PageTitle, SitePage, SitePageSkeleton } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { filesSummary, formatDate, plural, subjectCrumbs } from "@/components/site/resource-meta";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { ViewBeacon } from "@/components/site/view-beacon";
import { Card } from "@/components/ui/card";
import { resourceHref } from "@/lib/catalog/paths";
import { getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";

type Resource = NonNullable<Awaited<ReturnType<typeof getResource>>>;

export async function ResourceView({ resource, path }: { resource: Resource; path: SubjectPath }) {
  const { subject, files } = resource;
  const first = files[0];

  const siblings = await getSubject(path);
  const others = siblings
    ? [...siblings.papers, ...siblings.notes].filter((item) => item.id !== resource.id).slice(0, 8)
    : [];

  const totalBytes = files.reduce((sum, file) => sum + (file.sizeBytes ?? 0), 0);
  const filesFact = [plural(files.length, "file"), totalBytes ? formatFileSize(totalBytes) : null]
    .filter(Boolean)
    .join(" · ");

  const facts: [string, string][] = [["Kind", resourceKindLabel[resource.kind]]];
  if (resource.year) facts.push(["Year", String(resource.year)]);
  if (resource.kind === "question_paper") {
    if (resource.examLabel) facts.push(["Exam", resource.examLabel]);
  } else if (resource.unitNumber) {
    facts.push([
      "Unit",
      `${resource.unitNumber}${resource.unitTitle ? ` · ${resource.unitTitle}` : ""}`,
    ]);
  }
  facts.push(["Files", filesFact]);
  const published = formatDate(resource.publishedAt);
  if (published) facts.push(["Published", published]);
  facts.push(["Views", resource.viewCount.toLocaleString("en-US")]);
  facts.push(["Downloads", resource.downloadCount.toLocaleString("en-US")]);

  return (
    <SitePage
      crumbs={[...subjectCrumbs(subject, path, true), { label: resource.title }]}
      actions={
        <>
          {first?.kind === "pdf" ? (
            <DownloadButton
              resourceId={resource.id}
              url={first.url}
              filename={downloadName(subject.name, resource.title, first.name)}
              size="sm"
            />
          ) : null}
          <CopyLinkButton />
        </>
      }
    >
      <ViewBeacon resourceId={resource.id} />
      <PageTitle
        title={resource.title}
        description={resource.description}
        meta={
          <>
            <Badge>{resourceKindLabel[resource.kind]}</Badge>
            {resource.year ? <Badge mono>{resource.year}</Badge> : null}
          </>
        }
      />
      <PageBody>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 lg:min-h-[75vh]">
          <div>
            <ResourceViewer
              files={files.map((file) => ({
                id: file.id,
                kind: file.kind,
                url: file.url,
                name: file.name,
                sizeBytes: file.sizeBytes,
                width: file.width,
                height: file.height,
              }))}
              title={resource.title}
              resourceId={resource.id}
              subjectName={subject.name}
            />
          </div>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-medium">Details</h2>
            <dl className="space-y-2 text-xs">
              {facts.map(([term, value]) => (
                <div key={term} className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-muted">{term}</dt>
                  <dd className="tabular min-w-0 text-right text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-sm font-medium">More from {subject.name}</h2>
            {others.length === 0 ? (
              <p className="text-[13px] text-ink-muted">Nothing else here yet.</p>
            ) : (
              <ul className="-mx-2 space-y-0.5">
                {others.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={resourceHref(path, item.slug)}
                      className="block rounded px-2 py-1.5 transition-colors hover:bg-sunken"
                    >
                      <span className="block truncate text-[13px] text-ink">{item.title}</span>
                      <span className="tabular block font-mono text-[11px] text-ink-muted">
                        {resourceKindLabel[item.kind]} · {filesSummary(item.files)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
      </PageBody>
    </SitePage>
  );
}

export function ResourceViewSkeleton() {
  return (
    <SitePageSkeleton>
      <PageBody>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <span className="skeleton block h-[60vh] w-full rounded-lg" />
          <span className="skeleton block h-64 w-full rounded-lg" />
        </div>
      </PageBody>
    </SitePageSkeleton>
  );
}
