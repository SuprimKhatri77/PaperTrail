"use client";

import { ArrowDown, ArrowUp, FilePdf, UploadSimple, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { checkFileSet } from "@/lib/catalog/files";
import { formatFileSize } from "@/lib/catalog/resources";
import { uploadLimits } from "@/lib/catalog/upload-limits";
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
          "flex flex-col items-center border border-dashed px-6 py-10 text-center transition-colors duration-150",
          dragging ? "border-ink bg-sunken" : "lp-hatch border-line-strong",
          disabled && "opacity-60",
        )}
      >
        <UploadSimple size={22} className="text-ink-muted" aria-hidden />
        <p className="mt-3 text-sm text-ink">
          Drop a PDF or page images here, or{" "}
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
                  {formatFileSize(file.size)}
                </p>
              </div>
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
