import Link from "next/link";

import { CopyLinkButton } from "@/components/site/copy-link-button";
import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { FullscreenButton } from "@/components/site/fullscreen";
import { PageBody, PageTitle, SitePage } from "@/components/site/page";
import { RememberPaper } from "@/components/site/my-semester";
import { resourceSummary, searchContext } from "@/components/site/page-meta";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { filesSummary, formatDate, plural, subjectCrumbs } from "@/components/site/resource-meta";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { SendPaper } from "@/components/site/send-paper";
import { sendPaperSubject } from "@/components/site/subject-view";
import { ViewBeacon } from "@/components/site/view-beacon";
import { viewerId } from "@/components/site/viewer-id";
import { Card } from "@/components/ui/card";
import { resourceHref, subjectHref } from "@/lib/catalog/paths";
import { getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";
import { formatFileSize, resourceKindLabel, withSubject } from "@/lib/catalog/resources";
import { yearsLabel } from "@/lib/catalog/years";
import { cn } from "@/lib/utils";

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
      <RememberPaper
        href={resourceHref(path, resource.slug)}
        subject={subject.name}
        title={resource.title}
        place={searchContext(subject)}
      />
      <PageTitle
        // "Mathematics I · 2026": most titles are just a year or "Syllabus".
        title={withSubject(subject.name, resource.title)}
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
      {siblings ? <SubjectTabs subject={siblings} path={path} current={resource.kind} /> : null}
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

/**
 * The subject page's Question papers | Notes | Syllabus tabs, as links from a paper's own page to that tab
 * (the subject page opens the tab its hash names), this paper's kind underlined.
 */
function SubjectTabs({
  subject,
  path,
  current,
}: {
  subject: NonNullable<Awaited<ReturnType<typeof getSubject>>>;
  path: SubjectPath;
  current: Resource["kind"];
}) {
  const questions = subject.questions.repeated.length + subject.questions.practice.length;
  const tabs = [
    { id: "papers", kind: "question_paper", label: "Question papers", short: "Papers", count: subject.papers.length },
    { id: "notes", kind: "note", label: "Notes", short: null, count: subject.notes.length },
    { id: "syllabus", kind: "syllabus", label: "Syllabus", short: null, count: subject.syllabi.length },
    // As on the subject page: only once some are published.
    ...(questions ? [{ id: "questions", kind: null, label: "Questions", short: null, count: questions }] : []),
  ] as const;
  return (
    <nav aria-label={`${subject.name}: papers and notes`} className="border-b border-line px-4 pt-2 sm:px-6">
      <ul className="-mb-px flex">
        {tabs.map((tab) => (
          <li key={tab.id}>
            <Link
              href={`${subjectHref(path)}#${tab.id}`}
              aria-current={tab.kind === current ? "true" : undefined}
              className={cn(
                "flex h-11 items-center gap-2 px-2.5 text-[14px] whitespace-nowrap transition-colors duration-200 sm:px-3",
                tab.id === "papers" && "pl-0",
                tab.kind === current
                  ? "text-ink shadow-[inset_0_-2px_0_var(--color-ink)]"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {tab.short ? (
                <>
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </>
              ) : (
                tab.label
              )}
              <span className="tabular font-mono text-[11px] text-ink-muted">{tab.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
