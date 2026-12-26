"use client";

import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  DownloadSimple,
  FilePdf,
  LockSimple,
  ShareNetwork,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { ToolGlyph } from "@/components/file-tools/tool-glyph";
import { toolIcons } from "@/components/file-tools/tool-icon";
import { Alert } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { Tip } from "@/components/ui/tooltip";
import { fileTool, fileToolHref, type FileToolSlug } from "@/lib/file-tools/catalog";
import { fileKind, formatBytes } from "@/lib/file-tools/files";
import { handOff } from "@/lib/file-tools/handoff";
import { canShare, download, downloadAll, share, type Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Pieces every file tool page shares: the drop area, the file rows, the options aside, progress and the result bar
 * (download, share, zip, continue in another tool). The look follows the landing: hairlines, square corners, mono
 * labels, a dark key button for the main action.
 */

export const primaryButton =
  "group inline-flex h-10 items-center justify-center gap-2 bg-ink px-4 text-[14px] font-medium text-paper select-none " +
  "transition-[background-color,transform,opacity] duration-150 ease-out hover:bg-ink/88 active:scale-[0.98] " +
  "disabled:pointer-events-none disabled:opacity-45";

export const quietButton =
  "inline-flex h-9 items-center justify-center gap-1.5 border border-lp-line bg-lp-panel px-3 text-[13px] font-medium text-ink select-none " +
  "transition-[background-color,border-color,transform] duration-150 ease-out hover:border-ink/30 hover:bg-paper active:scale-[0.98] " +
  "disabled:pointer-events-none disabled:opacity-45";

/** Which tool's page this is, so the drop zone can show that tool's drawing. Set by ToolPage. */
const ToolSlugContext = createContext<FileToolSlug | null>(null);

export function ToolSlugProvider({ slug, children }: { slug: FileToolSlug; children: ReactNode }) {
  return <ToolSlugContext value={slug}>{children}</ToolSlugContext>;
}

/** "Your files stay on this device": said once near the drop area, plainly. */
export function StaysHere({ className }: { className?: string }) {
  return (
    <p className={cn("inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted", className)}>
      <LockSimple size={13} aria-hidden />
      Done in your browser. Your files are never uploaded.
    </p>
  );
}

/**
 * The big drop target: click to choose, drop files, or paste an image (⌘V / Ctrl+V anywhere on the page). With
 * `compact` it is a one-line "Add more" row under a list.
 */
export function DropZone({
  accept,
  multiple = true,
  onFiles,
  title,
  hint,
  compact = false,
  disabled = false,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
  hint: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();
  const slug = use(ToolSlugContext);

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    if (disabled) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName)))
      return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length) {
      event.preventDefault();
      onFiles(multiple ? files : files.slice(0, 1));
    }
  });
  useEffect(() => {
    const listener = (event: ClipboardEvent) => onPaste(event);
    document.addEventListener("paste", listener);
    return () => document.removeEventListener("paste", listener);
  }, []);

  const picker = (
    <input
      ref={input}
      type="file"
      accept={accept}
      multiple={multiple}
      hidden
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );

  const dragProps = {
    onDragOver: (event: React.DragEvent) => {
      event.preventDefault();
      if (!disabled) setOver(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setOver(false);
      if (disabled) return;
      const files = Array.from(event.dataTransfer.files);
      if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    },
  };

  if (compact) {
    return (
      <div
        {...dragProps}
        className={cn(
          "flex items-center justify-between gap-3 border border-dashed px-4 py-3 transition-colors duration-150",
          over ? "border-ink bg-paper" : "border-lp-line",
        )}
      >
        <p className="text-[13px] text-ink-muted">{hint}</p>
        <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={quietButton}>
          <UploadSimple size={14} aria-hidden />
          {title}
        </button>
        {picker}
      </div>
    );
  }

  return (
    <div
      {...dragProps}
      data-glyph-on={over || undefined}
      className={cn(
        "group/drop relative flex flex-col items-center justify-center px-6 py-12 text-center transition-colors duration-200 sm:py-16",
        over ? "bg-paper" : "lp-hatch",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-3 border border-dashed transition-colors duration-200",
          over ? "border-ink" : "border-lp-line",
        )}
      />
      {slug ? (
        // The tool's drawing plays while a file is held over the drop zone.
        <ToolGlyph slug={slug} className="relative h-28 w-44 border border-lp-line bg-lp-panel" />
      ) : (
        <span
          aria-hidden
          className={cn(
            "grid size-12 place-items-center border border-lp-line bg-lp-panel text-ink transition-transform duration-300 ease-out",
            over && "-translate-y-1",
          )}
        >
          <UploadSimple size={22} />
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        aria-describedby={hintId}
        className={cn(primaryButton, "relative mt-6")}
      >
        {title}
      </button>
      <p id={hintId} className="relative mt-3 max-w-sm text-[13px] text-ink-muted">
        {hint}
      </p>
      <StaysHere className="relative mt-5" />
      {picker}
    </div>
  );
}

/*
 * Object URLs for <img> previews, one per blob, shared by every component showing that blob. Each user counts;
 * when the last one goes the URL is freed a moment later, so React's dev double-mount (which unmounts and mounts
 * again at once) doesn't free it under an image that is still loading.
 */
const objectUrls = new WeakMap<Blob, { url: string; users: number; timer?: ReturnType<typeof setTimeout> }>();

function objectUrlFor(blob: Blob) {
  let entry = objectUrls.get(blob);
  if (!entry) {
    entry = { url: URL.createObjectURL(blob), users: 0 };
    objectUrls.set(blob, entry);
  }
  return entry.url;
}

export function useObjectUrl(blob: Blob | null) {
  const url = blob ? objectUrlFor(blob) : null;
  useEffect(() => {
    if (!blob) return;
    objectUrlFor(blob);
    const entry = objectUrls.get(blob)!;
    entry.users += 1;
    clearTimeout(entry.timer);
    return () => {
      entry.users -= 1;
      if (entry.users > 0) return;
      entry.timer = setTimeout(() => {
        if (entry.users > 0) return;
        URL.revokeObjectURL(entry.url);
        objectUrls.delete(blob);
      }, 1000);
    };
  }, [blob]);
  return url;
}

const subscribeNothing = () => () => {};

/** True once on the client (false in the server's HTML), without an effect. */
function useInBrowser() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

/** A small preview: the image itself, or a PDF mark. */
export function FileThumb({ file, className }: { file: Blob & { name?: string }; className?: string }) {
  const isImage = file.type.startsWith("image/");
  const url = useObjectUrl(isImage ? file : null);
  if (isImage && !url) {
    return <span className={cn("size-12 shrink-0 border border-lp-line bg-paper", className)} />;
  }
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- a local object URL
    <img src={url} alt="" className={cn("size-12 shrink-0 border border-lp-line bg-paper object-cover", className)} />
  ) : (
    <span
      className={cn(
        "grid size-12 shrink-0 place-items-center border border-lp-line bg-paper text-ink-muted",
        className,
      )}
    >
      <FilePdf size={20} aria-hidden />
    </span>
  );
}

export function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-8 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-paper hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/** A row's remove button (lists whose order matters add a grip: components/file-tools/sortable-list.tsx). */
export function RowControls({ name, onRemove, disabled }: { name: string; onRemove: () => void; disabled?: boolean }) {
  return (
    <div className="flex shrink-0">
      <IconButton label={`Remove ${name}`} disabled={disabled} onClick={onRemove}>
        <X size={15} />
      </IconButton>
    </div>
  );
}

export function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/**
 * Keep only the files a tool can read; say which were skipped and why (an iPhone's HEIC photo is the usual one).
 */
export function sortFiles(files: File[], wants: "image" | "pdf") {
  const kept: File[] = [];
  const skipped: string[] = [];
  let heic = false;
  for (const file of files) {
    const kind = fileKind(file);
    if (wants === "pdf" ? kind === "application/pdf" : kind && kind !== "application/pdf" && kind !== "heic") {
      kept.push(file);
    } else {
      if (kind === "heic") heic = true;
      skipped.push(file.name);
    }
  }
  let problem: string | null = null;
  if (heic) {
    problem =
      "HEIC photos (from an iPhone) can't be opened here yet. On the iPhone, share the photo and pick Save to Files as JPEG, or set Settings › Camera › Formats to Most Compatible.";
  } else if (skipped.length) {
    problem = `${skipped.length === 1 ? `${skipped[0]} isn't` : `${skipped.length} files aren't`} ${wants === "pdf" ? "a PDF" : "JPG, PNG or WebP images"}, so ${skipped.length === 1 ? "it was" : "they were"} skipped.`;
  }
  return { kept, problem };
}

/** The tool's two columns: what you're working on, and its options with the main button (sticky on wide screens). */
export function Workspace({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 border-b border-lp-line p-4 sm:p-5 lg:border-r lg:border-b-0">{main}</div>
      <aside className="min-w-0 p-4 sm:p-5">
        <div className="grid gap-6 lg:sticky lg:top-20">{aside}</div>
      </aside>
    </div>
  );
}

/** A small mono heading over a group of options. */
export function OptionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-2.5 font-mono text-[11px] tracking-tight text-ink-muted">{children}</p>;
}

/** A thin bar and a mono count while pages or photos are being worked through. */
export function Progress({ label, done, total }: { label: string; done?: number; total?: number }) {
  const share = total ? Math.round(((done ?? 0) / total) * 100) : null;
  return (
    <div role="status" aria-live="polite" className="grid gap-2">
      <div className="relative h-px overflow-hidden bg-lp-line">
        {share === null ? (
          <div className="absolute inset-y-0 w-1/3 animate-[progress-slide_1.1s_ease-in-out_infinite] bg-ink motion-reduce:animate-none" />
        ) : (
          <div className="h-full bg-ink transition-[width] duration-200 ease-out" style={{ width: `${share}%` }} />
        )}
      </div>
      <p className="flex items-center gap-2 font-mono text-[11.5px] text-ink-muted">
        <Spinner className="size-3" />
        {label}
        {total ? ` ${done ?? 0} of ${total}` : ""}
      </p>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return children ? <Alert>{children}</Alert> : null;
}

/** Before → after sizes, with the change: "2.4 MB → 186 KB  −92%". */
export function SizeChange({ before, after }: { before: number; after?: number }) {
  if (after === undefined) return <span className="font-mono text-[12px] text-ink-muted">{formatBytes(before)}</span>;
  const smaller = after < before;
  const change = before > 0 ? Math.round(((after - before) / before) * 100) : 0;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5 font-mono text-[12px] text-ink-muted">
      <span className="line-through decoration-ink-muted/50">{formatBytes(before)}</span>
      <ArrowRight size={10} aria-hidden className="self-center" />
      <span className="font-medium text-ink">{formatBytes(after)}</span>
      <span className={smaller ? "text-success" : "text-ink-muted"}>
        {change <= 0 ? `−${Math.abs(change)}%` : `+${change}%`}
      </span>
    </span>
  );
}

/**
 * Keeps a tool's working state on screen for a moment: a photo can be done in 40 ms, and a result that replaces the
 * button at once reads as "nothing happened" or "what happened?". Awaited before clearing the busy state. A quarter
 * second is enough to see the change; 700 ms made a 7 KB crop feel slow, as the floor was nearly all of the wait.
 */
export async function unhurried(started: number, least = 250) {
  const left = least - (performance.now() - started);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
}

/**
 * The finished state, said in words: a "Done" mark, a headline of what happened, and, when a size changed, a meter
 * whose after-bar shrinks (or grows) from the before-bar's length so the change is seen happening.
 */
export function Outcome({
  title,
  detail,
  before,
  after,
}: {
  title: ReactNode;
  detail?: ReactNode;
  before?: number;
  after?: number;
}) {
  const meter = before !== undefined && after !== undefined && before > 0 && after > 0;
  return (
    <div
      role="status"
      className="grid gap-3 border border-lp-line bg-lp-panel p-4 animate-[rise_380ms_var(--ease-out)] motion-reduce:animate-none"
    >
      <p className="flex items-center gap-1.5 font-mono text-[11px] tracking-[0.08em] text-success uppercase">
        <CheckCircle size={14} weight="fill" aria-hidden />
        Done
      </p>
      <p className="text-[17px] leading-snug font-medium text-pretty text-ink">{title}</p>
      {meter ? <SizeMeter before={before} after={after} /> : null}
      {detail ? <p className="text-[13px] leading-relaxed text-pretty text-ink-soft">{detail}</p> : null}
    </div>
  );
}

function SizeMeter({ before, after }: { before: number; after: number }) {
  const scale = Math.max(before, after);
  const width = (bytes: number) => `${Math.max(1.5, (bytes / scale) * 100)}%`;
  const rows = [
    { label: "Before", bytes: before, bar: "bg-ink-muted/35", style: { width: width(before) } },
    {
      label: "After",
      bytes: after,
      bar: after <= before ? "bg-success" : "bg-ink",
      // Starts at the before-bar's length and settles at its own.
      style: { width: width(after), "--meter-from": width(before) } as React.CSSProperties,
      grow: true,
    },
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 font-mono text-[11.5px]">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-ink-muted">{row.label}</dt>
          <div className="h-2 bg-lp-line/60" aria-hidden>
            <div
              className={cn(
                "h-full",
                row.bar,
                row.grow && "animate-[meter-settle_900ms_var(--ease-out)_150ms_both] motion-reduce:animate-none",
              )}
              style={row.style}
            />
          </div>
          <dd className={cn("text-right tabular-nums", row.grow ? "font-medium text-ink" : "text-ink-muted")}>
            {formatBytes(row.bytes)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * What to do with the results: download (one file, or all as a zip) on the left, the one thing to do; share (phones)
 * and start over as icons on the right, their names in a tooltip; then carry them into another tool.
 */
export function ResultBar({
  items,
  zipName,
  next = [],
  onReset,
  resetLabel = "Start over",
}: {
  items: Made[];
  zipName: string;
  next?: FileToolSlug[];
  onReset: () => void;
  resetLabel?: string;
}) {
  const [sharing, setSharing] = useState(false);
  const [zipping, setZipping] = useState(false);
  // Share sheets exist only in the browser, and only for some types.
  const inBrowser = useInBrowser();
  const shareable = useMemo(() => inBrowser && canShare(items), [inBrowser, items]);
  if (items.length === 0) return null;

  const files = () => items.map((item) => new File([item.blob], item.name, { type: item.blob.type }));

  return (
    <div className="grid gap-4 animate-[rise_380ms_var(--ease-out)]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={primaryButton}
          disabled={zipping}
          onClick={async () => {
            setZipping(true);
            try {
              await downloadAll(items, zipName);
            } finally {
              setZipping(false);
            }
          }}
        >
          {zipping ? <Spinner /> : <DownloadSimple size={16} aria-hidden />}
          {items.length === 1 ? "Download" : `Download all (${items.length}, zip)`}
        </button>
        <div className="ml-auto flex gap-2">
          {shareable ? (
            <Tip label="Share">
              <button
                type="button"
                aria-label="Share"
                className={cn(quietButton, "size-10 px-0")}
                disabled={sharing}
                onClick={async () => {
                  setSharing(true);
                  const done = await share(items);
                  setSharing(false);
                  if (!done) items.forEach(download);
                }}
              >
                {sharing ? <Spinner /> : <ShareNetwork size={16} aria-hidden />}
              </button>
            </Tip>
          ) : null}
          <Tip label={resetLabel}>
            <button type="button" aria-label={resetLabel} className={cn(quietButton, "size-10 px-0")} onClick={onReset}>
              <ArrowCounterClockwise size={16} aria-hidden />
            </button>
          </Tip>
        </div>
      </div>
      {next.length ? (
        <div>
          <OptionLabel>Continue with {items.length === 1 ? "this file" : "these files"}</OptionLabel>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {next.map((slug) => {
              const Icon = toolIcons[slug];
              return (
                <li key={slug}>
                  <Link
                    href={fileToolHref(slug) as Route}
                    onClick={() => handOff(files())}
                    className="group inline-flex items-center gap-1.5 text-[13.5px] text-ink-soft underline decoration-lp-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink/40"
                  >
                    <Icon size={14} aria-hidden />
                    {fileTool(slug).name}
                    <ArrowRight
                      size={12}
                      aria-hidden
                      className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** One file's download link inside a list row. */
export function DownloadOne({ item }: { item: Made }) {
  return (
    <IconButton label={`Download ${item.name}`} onClick={() => download(item)}>
      <DownloadSimple size={16} />
    </IconButton>
  );
}
