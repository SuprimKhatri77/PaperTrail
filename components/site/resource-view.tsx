import Link from "next/link";
import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { CopyLinkButton } from "@/components/site/copy-link-button";
import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { FullscreenButton } from "@/components/site/fullscreen";
import { PageBody, PageTitle, SitePage, TopBar } from "@/components/site/page";
import { resourceSummary } from "@/components/site/page-meta";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import { Badge } from "@/components/ui/badge";
import { filesSummary, formatDate, plural, subjectCrumbs, subjectPlace } from "@/components/site/resource-meta";
import { ResourceViewer } from "@/components/site/resource-viewer";
import { SendPaper } from "@/components/site/send-paper";
import {
  type PlaceKind,
  ResourceBodySkeleton,
  ResourceRailSkeleton,
  ResourceTitleSkeleton,
  ResourceTopBarSkeleton,
} from "@/components/site/skeletons";
import { PaperQuestions } from "@/components/site/subject-questions";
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
type Siblings = Awaited<ReturnType<typeof getSubject>>;

/** A paper or note page's data: the resource and its subject's address. */
export type ResourcePageData = { resource: Resource; path: SubjectPath };

/*
 * A paper or note page, in four parts that each stream in their own Suspense
 * boundary, as a subject page does (components/site/subject-view.tsx): the
 * top bar and the title band need only the resource, so they show without
 * waiting for the viewer, the rail or the subject's listing (`siblings`,
 * loaded alongside, not after).
 */
export function ResourceView({
  page,
  siblings,
  kind,
}: {
  page: Promise<ResourcePageData>;
  siblings: Promise<Siblings>;
  kind: PlaceKind;
}) {
  return (
    <SitePage
      topBar={
        <Suspense fallback={<ResourceTopBarSkeleton kind={kind} />}>
          <ResourceTopBar page={page} />
        </Suspense>
      }
      rail={
        <Suspense fallback={<ResourceRailSkeleton />}>
          <ResourceRail page={page} siblings={siblings} />
        </Suspense>
      }
    >
      <Suspense fallback={<ResourceTitleSkeleton />}>
        <ResourceTitle page={page} />
      </Suspense>
      <Suspense fallback={<ResourceBodySkeleton />}>
        <ResourceBody page={page} siblings={siblings} />
      </Suspense>
    </SitePage>
  );
}

async function ResourceTopBar({ page }: { page: Promise<ResourcePageData> }) {
  const { resource, path } = await page;
  const { subject, files } = resource;
  const first = files[0];
  return (
    <TopBar
      crumbs={[...subjectCrumbs(subject, path, true), { label: resource.title }]}
      bar={<CatalogBar place={subjectPlace(subject, path, true)} />}
      actions={
        <>
          {first ? <FullscreenButton target={viewerId(resource.id)} shortcut compact /> : null}
          {first?.kind === "pdf" ? (
            <DownloadButton
              resourceId={resource.id}
              url={first.url}
              filename={downloadName(subject.name, resource.title, first.name)}
              size="sm"
              compact
            />
          ) : null}
          <CopyLinkButton compact />
        </>
      }
    />
  );
}

async function ResourceTitle({ page }: { page: Promise<ResourcePageData> }) {
  const { resource } = await page;
  const { subject } = resource;
  return (
    <>
      <ViewBeacon resourceId={resource.id} />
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
    </>
  );
}

async function ResourceBody({ page, siblings }: { page: Promise<ResourcePageData>; siblings: Promise<Siblings> }) {
  const [{ resource, path }, listing] = await Promise.all([page, siblings]);
  const { subject, files } = resource;
  return (
    <>
      {listing ? <SubjectTabs subject={listing} path={path} current={resource.kind} /> : null}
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

        {resource.kind === "question_paper" && listing ? (
          <PaperQuestions questions={listing.questions} resourceSlug={resource.slug} path={path} />
        ) : null}

        {/* On wide screens these sit in the right rail. */}
        <div className="grid gap-4 sm:grid-cols-2 xl:hidden">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-medium">Details</h2>
            <Details resource={resource} />
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-medium">More from {subject.name}</h2>
            <MoreFrom resource={resource} siblings={listing} path={path} />
          </Card>
        </div>
      </PageBody>
    </>
  );
}

async function ResourceRail({ page, siblings }: { page: Promise<ResourcePageData>; siblings: Promise<Siblings> }) {
  const [{ resource, path }, listing] = await Promise.all([page, siblings]);
  const { subject } = resource;
  return (
    <>
      <RailSection title="Details">
        <Details resource={resource} />
      </RailSection>
      <RailSection title={`More from ${subject.name}`}>
        <MoreFrom resource={resource} siblings={listing} path={path} />
      </RailSection>
      <SubjectRail path={path} place={placeOfSubject(subject)} exclude={resource.id} />
    </>
  );
}

/** Kind, year, exam or unit, files, dates and counts, as label–value pairs. */
function Details({ resource }: { resource: Resource }) {
  const { files } = resource;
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

  return (
    <dl className="space-y-2 text-xs">
      {facts.map(([term, value]) => (
        <div key={term} className="flex items-baseline justify-between gap-4">
          <dt className="text-ink-muted">{term}</dt>
          <dd className="tabular min-w-0 text-right text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Up to eight of the subject's other papers and notes. */
function MoreFrom({ resource, siblings, path }: { resource: Resource; siblings: Siblings; path: SubjectPath }) {
  const others = siblings
    ? [...siblings.papers, ...siblings.notes, ...siblings.syllabi].filter((item) => item.id !== resource.id).slice(0, 8)
    : [];
  if (others.length === 0) return <p className="text-[13px] text-ink-muted">Nothing else here yet.</p>;
  return (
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
