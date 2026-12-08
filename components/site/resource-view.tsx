import { ArrowSquareOut, CaretRight, FilePdf } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { DownloadButton } from "@/components/site/download-button";
import { PageHeading, SitePage } from "@/components/site/page";
import {
  filesSummary,
  formatDate,
  subjectCrumbs,
} from "@/components/site/resource-meta";
import { ViewBeacon } from "@/components/site/view-beacon";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Frame } from "@/components/ui/frame";
import { resourceHref, subjectHref } from "@/lib/catalog/paths";
import { getResource, getSubject, type SubjectPath } from "@/lib/catalog/queries";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { slugify } from "@/lib/catalog/slug";

type Resource = NonNullable<Awaited<ReturnType<typeof getResource>>>;

export async function ResourceView({ resource, path }: { resource: Resource; path: SubjectPath }) {
  const { subject, files } = resource;
  const first = files[0];
  const isPdf = first?.kind === "pdf";

  const meta: string[] = [resourceKindLabel[resource.kind]];
  if (resource.kind === "question_paper") {
    if (resource.year) meta.push(String(resource.year));
    if (resource.examLabel) meta.push(resource.examLabel);
  } else if (resource.unitNumber) {
    meta.push(`Unit ${resource.unitNumber}`);
  }
  meta.push(filesSummary(files));
  const published = formatDate(resource.publishedAt);
  if (published) meta.push(`Published ${published}`);

  const siblings = await getSubject(path);
  const others = siblings
    ? [...siblings.papers, ...siblings.notes].filter((item) => item.id !== resource.id).slice(0, 6)
    : [];

  return (
    <SitePage>
      <ViewBeacon resourceId={resource.id} />
      <PageHeading
        crumbs={[...subjectCrumbs(subject, path, true), { label: resource.title }]}
        title={resource.title}
        description={resource.description}
        actions={
          <>
            {isPdf ? (
              <DownloadButton
                resourceId={resource.id}
                url={first.url}
                filename={downloadName(subject.name, resource.title, first.name)}
              />
            ) : null}
            <ButtonLink href={subjectHref(path)} variant="secondary">
              Back to {subject.name}
            </ButtonLink>
          </>
        }
      />

      <ul className="-mt-4 mb-8 flex flex-wrap gap-x-2 gap-y-1 text-sm text-ink-soft">
        {meta.map((item, index) => (
          <li key={item} className="tabular inline-flex items-center gap-2">
            {index > 0 ? <span aria-hidden className="text-line-strong">/</span> : null}
            {item}
          </li>
        ))}
      </ul>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          {!first ? (
            <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-muted">
              This file is not available.
            </p>
          ) : isPdf ? (
            <PdfViewer file={first} title={resource.title} />
          ) : (
            <ImagePages files={files} title={resource.title} resourceId={resource.id} subjectName={subject.name} />
          )}
        </div>

        <aside aria-labelledby="more-heading">
          <h2 id="more-heading" className="mb-3 text-base font-medium">
            More from {subject.name}
          </h2>
          {others.length === 0 ? (
            <p className="text-sm text-ink-muted">Nothing else here yet.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised">
              {others.map((item) => (
                <li key={item.id}>
                  <Link
                    href={resourceHref(path, item.slug)}
                    className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-sunken"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="tabular mt-0.5 block font-mono text-xs text-ink-muted">
                        {resourceKindLabel[item.kind]} · {filesSummary(item.files)}
                      </span>
                    </span>
                    <CaretRight size={14} aria-hidden className="shrink-0 text-ink-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </SitePage>
  );
}

type FileRow = Resource["files"][number];

function PdfViewer({ file, title }: { file: FileRow; title: string }) {
  return (
    <div>
      {/* Small screens: most mobile browsers cannot render a PDF inline. */}
      <Frame className="bg-surface-raised p-5 sm:hidden">
        <div className="flex items-start gap-3">
          <FilePdf size={24} aria-hidden className="shrink-0 text-ink-muted" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{file.name}</p>
            {file.sizeBytes ? (
              <p className="tabular mt-0.5 font-mono text-xs text-ink-muted">
                {formatFileSize(file.sizeBytes)}
              </p>
            ) : null}
          </div>
        </div>
        <a
          href={file.url}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ variant: "secondary", className: "mt-4 w-full" })}
        >
          <ArrowSquareOut size={16} aria-hidden />
          Open PDF
        </a>
      </Frame>

      <Frame className="hidden bg-surface-raised sm:block">
        <iframe
          src={file.url}
          title={`${title} (PDF)`}
          className="block h-[80vh] w-full"
        />
      </Frame>
      <p className="mt-3 hidden text-sm text-ink-muted sm:block">
        Can&apos;t see the PDF?{" "}
        <a
          href={file.url}
          target="_blank"
          rel="noopener"
          className="text-ink underline underline-offset-2 hover:text-ink-soft"
        >
          Open it in a new tab
        </a>
      </p>
    </div>
  );
}

function ImagePages({
  files,
  title,
  resourceId,
  subjectName,
}: {
  files: FileRow[];
  title: string;
  resourceId: string;
  subjectName: string;
}) {
  return (
    <ol className="space-y-6">
      {files.map((file, index) => (
        <li key={file.id}>
          <Frame className="bg-surface-raised">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
              <span className="tabular font-mono text-xs text-ink-muted">
                Page {index + 1} / {files.length}
              </span>
              <DownloadButton
                resourceId={resourceId}
                url={file.url}
                filename={downloadName(subjectName, `${title} page ${index + 1}`, file.name)}
                variant="ghost"
                size="sm"
                className="-my-1 -mr-2 h-7 px-2 text-xs"
              >
                Download page<span className="sr-only"> {index + 1}</span>
              </DownloadButton>
            </div>
            {/* Plain img: scans stay full resolution and skip the image optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={file.url}
              alt={`Page ${index + 1} of ${title}`}
              width={file.width ?? undefined}
              height={file.height ?? undefined}
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
              className="block h-auto w-full"
            />
          </Frame>
        </li>
      ))}
    </ol>
  );
}

export function ResourceViewSkeleton() {
  return (
    <SitePage>
      <div className="mb-10" aria-hidden>
        <span className="skeleton mb-6 block h-3.5 w-72 max-w-full" />
        <span className="skeleton block h-10 w-80 max-w-full" />
        <span className="skeleton mt-4 block h-4 w-64 max-w-full" />
      </div>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem]" aria-hidden>
        <span className="skeleton block h-[60vh] w-full" />
        <div>
          <span className="skeleton mb-3 block h-5 w-40" />
          <span className="skeleton block h-40 w-full rounded-lg" />
        </div>
      </div>
    </SitePage>
  );
}


/** "microprocessor-2024-fall-regular.pdf", keeping the stored file's extension. */
function downloadName(subject: string, title: string, storedName: string) {
  const extension = /\.[a-z0-9]{2,5}$/i.exec(storedName)?.[0].toLowerCase() ?? "";
  return `${slugify(`${subject} ${title}`) || "download"}${extension}`;
}
