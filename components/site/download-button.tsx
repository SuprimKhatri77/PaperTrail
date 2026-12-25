"use client";

import { DownloadSimple } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";

import { cn } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { sendCounterBeacon } from "./view-beacon";

/**
 * Saves a stored file under a readable name. The storage host serves files
 * inline (and allows any origin), so the file is fetched and saved from a
 * blob. Without JavaScript, or if the fetch fails, the link just opens the
 * file in a new tab.
 */
export function DownloadButton({
  resourceId,
  url,
  filename,
  variant = "primary",
  size = "md",
  compact = false,
  className,
  children,
}: {
  resourceId: string;
  url: string;
  filename: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  /** On a phone, a square icon button (the label stays for screen readers). */
  compact?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const [pending, setPending] = useState(false);

  async function download(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (pending) return;
    setPending(true);
    sendCounterBeacon(resourceId, "download");
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setPending(false);
    }
  }

  return (
    <a
      href={url}
      download={filename}
      target="_blank"
      rel="noopener noreferrer"
      onClick={download}
      aria-busy={pending || undefined}
      className={buttonClasses({ variant, size, className: cn(compact && "max-sm:w-7 max-sm:px-0", className) })}
    >
      {pending ? <Spinner /> : <DownloadSimple size={16} aria-hidden />}
      <span className={compact ? "max-sm:sr-only" : undefined}>{children ?? "Download"}</span>
    </a>
  );
}
