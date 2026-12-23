import { ArrowSquareOut, FilePdf } from "@phosphor-icons/react/ssr";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { FullscreenTarget } from "@/components/site/fullscreen";
import { viewerId } from "@/components/site/viewer-id";
import { buttonClasses } from "@/components/ui/button";
import { formatFileSize } from "@/lib/catalog/resources";
import { fileHref } from "@/lib/storage/file-href";
import { cn } from "@/lib/utils";

export type ViewerFile = {
  id: string;
  kind: "pdf" | "image";
  url: string;
  name: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
};

/**
 * Shows a resource's files: a PDF in an iframe, or image pages one under
 * the other. With `fill` it takes the full height of its parent (the peek
 * panel); otherwise the PDF gets a fixed viewport-relative height.
 */
export function ResourceViewer({
  files,
  title,
  resourceId,
  subjectName,
  fill = false,
  lazy = false,
}: {
  files: ViewerFile[];
  title: string;
  resourceId: string;
  subjectName: string;
  fill?: boolean;
  /** Load only when scrolled near (several viewers on one page). */
  lazy?: boolean;
}) {
  const first = files[0];
  if (!first) {
    return (
      <p className="m-4 rounded-md border border-dashed border-line-strong px-4 py-10 text-center text-[13px] text-ink-muted">
        This file is not available.
      </p>
    );
  }
  return (
    <FullscreenTarget id={viewerId(resourceId)} title={title}>
      {first.kind === "pdf" ? (
        <PdfViewer file={first} title={title} fill={fill} />
      ) : (
        <ImagePages
          files={files}
          title={title}
          resourceId={resourceId}
          subjectName={subjectName}
          fill={fill}
          lazy={lazy}
        />
      )}
    </FullscreenTarget>
  );
}

function PdfViewer({ file, title, fill }: { file: ViewerFile; title: string; fill: boolean }) {
  // Through this site, so the service worker can keep it for offline.
  const href = fileHref(file.url);
  return (
    <div
      className={cn(
        fill && "flex h-full flex-col",
        "group-data-[fullscreen]/fs:flex group-data-[fullscreen]/fs:h-full group-data-[fullscreen]/fs:flex-col",
      )}
    >
      {/* Small screens: most mobile browsers cannot render a PDF inline. */}
      <div className="rounded-md border border-line bg-surface-raised p-4 max-sm:m-4 sm:hidden">
        <div className="flex items-start gap-3">
          <FilePdf size={24} aria-hidden className="shrink-0 text-ink-muted" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">{file.name}</p>
            {file.sizeBytes ? (
              <p className="tabular mt-0.5 font-mono text-xs text-ink-muted">{formatFileSize(file.sizeBytes)}</p>
            ) : null}
          </div>
        </div>
        <a
          href={href}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-3 w-full" })}
        >
          <ArrowSquareOut size={16} aria-hidden />
          Open PDF
        </a>
      </div>

      <iframe
        src={href}
        title={`${title} (PDF)`}
        // Always lazy: a hidden (display: none) iframe still fetches its PDF
        // unless it is lazy, so phones, which get the card above, would
        // download the whole file. In view on wider screens, it loads at once.
        loading="lazy"
        className={cn(
          fill
            ? "hidden min-h-0 w-full flex-1 bg-surface-raised sm:block"
            : "hidden h-[75vh] w-full rounded-md border border-line bg-surface-raised sm:block",
          // Full screen: the PDF takes all the space under the bar.
          "group-data-[fullscreen]/fs:h-auto group-data-[fullscreen]/fs:min-h-0 group-data-[fullscreen]/fs:flex-1 group-data-[fullscreen]/fs:rounded-none group-data-[fullscreen]/fs:border-0",
        )}
      />
      <p
        className={cn(
          fill
            ? "hidden shrink-0 border-t border-line px-4 py-2 text-xs text-ink-muted sm:block"
            : "mt-2 hidden text-xs text-ink-muted sm:block",
          "group-data-[fullscreen]/fs:hidden",
        )}
      >
        Can&apos;t see the PDF?{" "}
        <a
          href={href}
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
  fill,
  lazy,
}: {
  files: ViewerFile[];
  title: string;
  resourceId: string;
  subjectName: string;
  fill: boolean;
  lazy: boolean;
}) {
  return (
    <ol
      className={cn(
        fill ? "space-y-4 p-4" : "space-y-4",
        // Full screen: pages centred at a readable width.
        "group-data-[fullscreen]/fs:mx-auto group-data-[fullscreen]/fs:max-w-4xl group-data-[fullscreen]/fs:p-4",
      )}
    >
      {files.map((file, index) => (
        <li key={file.id} className="overflow-hidden rounded-md border border-line bg-surface-raised">
          <div className="flex h-9 items-center justify-between gap-3 border-b border-line pr-1 pl-3">
            <span className="tabular font-mono text-xs text-ink-muted">
              Page {index + 1} / {files.length}
            </span>
            <DownloadButton
              resourceId={resourceId}
              url={file.url}
              filename={downloadName(subjectName, `${title} page ${index + 1}`, file.name)}
              variant="ghost"
              size="sm"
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
            loading={index === 0 && !lazy ? "eager" : "lazy"}
            decoding="async"
            // Without a stored size (older uploads), reserve an A4-shaped box.
            className={
              file.width && file.height ? "block h-auto w-full" : "block aspect-[1/1.414] w-full object-contain"
            }
          />
        </li>
      ))}
    </ol>
  );
}
