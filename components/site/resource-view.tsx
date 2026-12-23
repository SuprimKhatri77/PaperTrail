import Link from "next/link";

import { CopyLinkButton } from "@/components/site/copy-link-button";
import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { FullscreenButton } from "@/components/site/fullscreen";
import { PageBody, PageTitle, SitePage } from "@/components/site/page";
import { resourceSummary } from "@/components/site/page-meta";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { filesSummary, formatDate, plural, subjectCrumbs } from "@/components/site/resource-meta";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { SendPaper } from "@/components/site/send-paper";
import { sendPaperSubject } from "@/components/site/subject-view";
import { ViewBeacon } from "@/components/site/view-beacon";
import { viewerId } from "@/components/site/viewer-id";
import { Card } from "@/components/ui/card";
import { resourceHref } from "@/lib/catalog/paths";
import { getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { yearsLabel } from "@/lib/catalog/years";

type Resource = NonNullable<Awaited<ReturnType<typeof getResource>>>;

/** `siblings` is the subject's listing, fetched alongside the resource (not after it). */
export function ResourceView({
  resource,
  siblings,
  path,
}: {
  resource: Resource;
  siblings: Awaited<ReturnType<typeof getSubject>>;
  path: SubjectPath;
}) {
  const { subject, files } = resource;
  const first = files[0];

  const others = siblings
    ? [...siblings.papers, ...siblings.notes, ...siblings.syllabi].filter((item) => item.id !== resource.id).slice(0, 8)
    : [];

  const totalBytes = files.reduce((sum, file) => sum + (file.sizeBytes ?? 0), 0);
  const filesFact = [plural(files.length, "file"), totalBytes ? formatFileSize(totalBytes) : null]
    .filter(Boolean)
    .join(" · ");

  const facts: [string, string][] = [["Kind", resourceKindLabel[resource.kind]]];
  if (resource.year) facts.push([resource.yearFrom ? "Years" : "Year", yearsLabel(resource)]);
  if (resource.kind === "question_paper") {
    if (resource.examLabel) facts.push(["Exam", resource.examLabel]);
  } else if (resource.unitNumber) {
    facts.push(["Unit", `${resource.unitNumber}${resource.unitTitle ? ` · ${resource.unitTitle}` : ""}`]);
  }
  facts.push(["Files", filesFact]);
  const published = formatDate(resource.publishedAt);
  if (published) facts.push(["Published", published]);
  facts.push(["Views", resource.viewCount.toLocaleString("en-US")]);
  facts.push(["Downloads", resource.downloadCount.toLocaleString("en-US")]);

  const details = (
    <dl className="space-y-2 text-xs">
      {facts.map(([term, value]) => (
        <div key={term} className="flex items-baseline justify-between gap-4">
          <dt className="text-ink-muted">{term}</dt>
          <dd className="tabular min-w-0 text-right text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
  const more =
    others.length === 0 ? (
      <p className="text-[13px] text-ink-muted">Nothing else here yet.</p>
    ) : (
      <ul className="-mx-2 space-y-0.5">
        {others.map((item) => (
          <li key={item.id}>
            <Link href={resourceHref(path, item.slug)} className="block px-2 py-1.5 transition-colors hover:bg-ink/5">
              <span className="block truncate text-[13px] text-ink">{item.title}</span>
              <span className="tabular block font-mono text-[11px] text-ink-muted">
                {resourceKindLabel[item.kind]} · {filesSummary(item.files)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );

  return (
    <SitePage
      crumbs={[...subjectCrumbs(subject, path, true), { label: resource.title }]}
      actions={
        <>
          {first ? <FullscreenButton target={viewerId(resource.id)} pdf={first.kind === "pdf"} shortcut /> : null}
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
      rail={
        <>
          <RailSection title="Details">{details}</RailSection>
          <RailSection title={`More from ${subject.name}`}>{more}</RailSection>
          <SubjectRail path={path} place={placeOfSubject(subject)} exclude={resource.id} />
        </>
      }
    >
      <ViewBeacon resourceId={resource.id} />
      <PageTitle
        title={resource.title}
        // Without a description of its own, a sentence on what it is: a page holding only a PDF gives search
        // engines little to read.
        description={resource.description || resourceSummary(resource)}
        meta={
          <>
            <Badge>{resourceKindLabel[resource.kind]}</Badge>
            {resource.year ? <Badge mono>{yearsLabel(resource)}</Badge> : null}
          </>
        }
        actions={
          <SendPaper
            subject={sendPaperSubject(subject)}
            defaultKind={resource.kind === "note" ? "note" : "question_paper"}
          />
        }
      />
      <PageBody>
        <div className="min-w-0 lg:min-h-[75vh]">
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

        {/* On wide screens these sit in the right rail. */}
        <div className="grid gap-4 sm:grid-cols-2 xl:hidden">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-medium">Details</h2>
            {details}
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-medium">More from {subject.name}</h2>
            {more}
          </Card>
        </div>
      </PageBody>
    </SitePage>
  );
}
