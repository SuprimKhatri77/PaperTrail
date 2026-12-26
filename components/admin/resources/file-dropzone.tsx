"use client";

import { ArrowDown, ArrowsInSimple, ArrowUp, FilePdf, UploadSimple, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { checkFileSet } from "@/lib/catalog/files";
import { formatFileSize } from "@/lib/catalog/resources";
import { uploadLimits } from "@/lib/catalog/upload-limits";
import { outputName } from "@/lib/file-tools/files";
import { cn } from "@/lib/utils";

const accept = [...uploadLimits.pdfMimeTypes, ...uploadLimits.imageMimeTypes].join(",");

/** Picks one PDF, or images in page order. The parent owns the file list. */
export function FileDropzone({
  files,
  onChange,
  disabled,
  progress,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  /** 0–100 while uploading */
  progress?: number | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  // Shrinking a too-big file in place: which one (by its place in the list), how far, and what went wrong.
  const [shrinking, setShrinking] = useState<{ file: File; label: string } | null>(null);
  const [shrinkProblem, setShrinkProblem] = useState<{ file: File; message: string } | null>(null);

  const check = files.length
    ? checkFileSet(files.map((file) => ({ mimeType: file.type, sizeBytes: file.size })))
    : null;

  const previews = useMemo(
    () => files.map((file) => (file.type.startsWith("image/") ? URL.createObjectURL(file) : null)),
    [files],
  );
  useEffect(() => () => previews.forEach((url) => url && URL.revokeObjectURL(url)), [previews]);

  function add(list: FileList | null) {
    if (!list?.length) return;
    const incoming = Array.from(list);
    // A PDF replaces the selection; images append as further pages.
    const next = incoming.some((file) => file.type === "application/pdf")
      ? incoming.slice(0, 1)
      : [...files.filter((file) => file.type !== "application/pdf"), ...incoming];
    onChange(next);
  }

  const limitFor = (file: File) =>
    file.type === "application/pdf" ? uploadLimits.pdfMaxBytes : uploadLimits.imageMaxBytes;

  /**
   * "Compress it here": the file tools' compressors, in the browser, then the smaller copy takes the big one's place
   * in the list. Images aim a little under the limit as JPEG; a PDF is redrawn page by page (Balanced, then Strong).
   */
  async function shrink(file: File) {
    setShrinkProblem(null);
    const limit = limitFor(file);
    try {
      let smaller: File | null = null;
      if (file.type === "application/pdf") {
        setShrinking({ file, label: "Compressing pages" });
        const { shrinkPdfUnder } = await import("@/lib/file-tools/shrink-pdf");
        const result = await shrinkPdfUnder(file, limit * 0.97, (done, total) =>
          setShrinking({ file, label: `Compressing page ${done} of ${total}` }),
        );
        if (result) smaller = new File([result.blob], file.name, { type: "application/pdf" });
      } else {
        setShrinking({ file, label: "Compressing" });
        const { compressImage } = await import("@/lib/file-tools/image-client");
        const result = await compressImage(file, {
          type: "image/jpeg",
          targetBytes: Math.floor(limit * 0.95),
          maxSide: null,
        });
        if (result.blob.size <= limit) {
          smaller = new File([result.blob], outputName(file.name, "", "jpg"), { type: "image/jpeg" });
        }
      }
      if (!smaller) {
        setShrinkProblem({
          file,
          message:
            file.type === "application/pdf"
              ? "It couldn't get under 20 MB. Split it into parts with Merge PDFs (keep some of the pages in each)."
              : "It couldn't get under 5 MB.",
        });
        return;
      }
      onChange(files.map((item) => (item === file ? smaller : item)));
    } catch (error) {
      setShrinkProblem({ file, message: error instanceof Error ? error.message : "It couldn't be compressed." });
    } finally {
      setShrinking(null);
    }
  }

  function move(index: number, by: -1 | 1) {
    const next = [...files];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  }

  return (
    <div className="grid gap-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) add(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center border border-dashed px-6 text-center transition-colors duration-150",
          // Smaller once there are files, so their list stays near the top.
          files.length ? "py-5" : "py-10",
          dragging ? "border-ink bg-sunken" : "lp-hatch border-line-strong",
          disabled && "opacity-60",
        )}
      >
        <UploadSimple size={22} className={cn("text-ink-muted", files.length > 0 && "hidden")} aria-hidden />
        <p className={cn("text-sm text-ink", !files.length && "mt-3")}>
          {/* A PDF replaces what's chosen and images add pages (add), so the hint follows what's there. */}
          {!files.length
            ? "Drop a PDF or page images here, or "
            : files.some((file) => file.type === "application/pdf")
              ? "Drop page images or another PDF to replace this one, or "
              : "Drop more page images, or a PDF to replace them, or "}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="font-medium underline underline-offset-4 hover:text-ink-soft"
          >
            choose files
          </button>
        </p>
        <p className="mt-1 text-[13px] text-ink-muted">
          One PDF up to 20 MB, or up to 30 JPG, PNG or WebP images (5 MB each)
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple
          hidden
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {check && !check.ok ? (
        <p role="alert" className="text-[13px] text-danger">
          {check.error}
          {files.some((file) => file.size > limitFor(file)) ? (
            <span className="text-ink-soft">
              {" "}
              Use Compress it here next to it: it&rsquo;s done on your device, or open the{" "}
              {/* A new tab, so what's typed in this form stays. */}
              <a
                href={
                  files.some((file) => file.type === "application/pdf")
                    ? "/tools/compress-pdf"
                    : "/tools/compress-image"
                }
                target="_blank"
                rel="noopener"
                className="underline underline-offset-4 hover:text-ink"
              >
                compressor
              </a>{" "}
              for more choices.
            </span>
          ) : null}
        </p>
      ) : null}

      {files.length ? (
        <ol className="divide-y divide-line border-y border-line">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-3 py-2.5">
              {previews[index] ? (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img src={previews[index]!} alt="" className="size-10 shrink-0 border border-line object-cover" />
              ) : (
                <span className="flex size-10 shrink-0 items-center justify-center border border-line bg-paper">
                  <FilePdf size={18} className="text-ink-muted" aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{file.name}</p>
                <p className="font-mono text-xs text-ink-muted">
                  {files.length > 1 ? `page ${index + 1} · ` : ""}
                  <span className={file.size > limitFor(file) ? "text-danger" : undefined}>
                    {formatFileSize(file.size)}
                  </span>
                  {file.size > limitFor(file) ? ` · over ${file.type === "application/pdf" ? "20" : "5"} MB` : ""}
                </p>
                {shrinking?.file === file ? (
                  <p role="status" className="mt-1 font-mono text-xs text-ink-soft">
                    {shrinking.label}…
                  </p>
                ) : shrinkProblem?.file === file ? (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {shrinkProblem.message}
                  </p>
                ) : null}
              </div>
              {file.size > limitFor(file) && shrinking?.file !== file ? (
                <button
                  type="button"
                  disabled={disabled || Boolean(shrinking)}
                  onClick={() => shrink(file)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 border border-line-strong px-2.5 text-xs font-medium text-ink transition-colors hover:bg-sunken disabled:pointer-events-none disabled:opacity-50"
                >
                  <ArrowsInSimple size={13} aria-hidden />
                  Compress it here
                </button>
              ) : null}
              {files.length > 1 ? (
                <div className="flex">
                  <IconButton label="Move up" disabled={disabled || index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp size={15} />
                  </IconButton>
                  <IconButton
                    label="Move down"
                    disabled={disabled || index === files.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={15} />
                  </IconButton>
                </div>
              ) : null}
              <IconButton
                label={`Remove ${file.name}`}
                disabled={disabled}
                onClick={() => onChange(files.filter((_, at) => at !== index))}
              >
                <X size={15} />
              </IconButton>
            </li>
          ))}
        </ol>
      ) : null}

      {typeof progress === "number" ? (
        <div className="grid gap-1.5" role="status" aria-live="polite">
          <div className="h-px overflow-hidden bg-line-strong">
            <div className="h-full bg-ink transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} />
          </div>
          <p className="font-mono text-xs text-ink-muted">Uploading {progress}%</p>
        </div>
      ) : null}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
