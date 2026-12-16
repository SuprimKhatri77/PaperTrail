"use client";

import { ArrowSquareOut, CaretDown, CaretUp } from "@phosphor-icons/react";
import type { Route } from "next";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { DownloadButton } from "@/components/site/download-button";
import { downloadName } from "@/components/site/download-name";
import { FullscreenButton } from "@/components/site/fullscreen";
import { ResourceViewer, type ViewerFile } from "@/components/site/resource-viewer";
import { sendCounterBeacon } from "@/components/site/view-beacon";
import { viewerId } from "@/components/site/viewer-id";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

/*
 * The peek panel: a table row opens its paper or note in a side panel, with
 * the row's key in the address (?peek=…) so a peek can be shared and the back
 * button closes it. j/k step through the table's rows while it is open.
 */

export type PeekRow = {
  id: string;
  /** What goes in ?peek= (a slug on the subject page, the id where slugs repeat). */
  key: string;
  href: string;
  title: string;
  subjectName: string;
  filesSummary: string;
  files: ViewerFile[];
};

/** A left click without modifier keys: open the peek instead of following the link. */
export function isPlainClick(event: React.MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.defaultPrevented
  );
}

function writeUrl(key: string | null, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  if (key) url.searchParams.set("peek", key);
  else url.searchParams.delete("peek");
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/**
 * The peeked key, kept in step with ?peek= (first load and back/forward).
 * `accept` says whether a key from the address belongs to this table, and may
 * prepare for it (e.g. switch to the tab that holds it).
 */
export function usePeek(accept: (key: string) => boolean) {
  const [peek, setPeek] = useState<string | null>(null);
  // True when the open panel added a history entry (so closing can go back).
  const pushed = useRef(false);

  const show = useEffectEvent((key: string | null) => setPeek(key && accept(key) ? key : null));
  useEffect(() => {
    const fromUrl = () => new URLSearchParams(window.location.search).get("peek");
    queueMicrotask(() => show(fromUrl()));
    const onPop = () => {
      pushed.current = false;
      show(fromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function open(key: string) {
    if (peek) {
      writeUrl(key, "replace");
    } else {
      writeUrl(key, "push");
      pushed.current = true;
    }
    setPeek(key);
  }

  function step(key: string) {
    writeUrl(key, "replace");
    setPeek(key);
  }

  function close() {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
      return;
    }
    writeUrl(null, "replace");
    setPeek(null);
  }

  return { peek, open, step, close };
}

/**
 * The side panel for one row, with previous/next, download and "Open page".
 * Stays mounted with `row` null so the panel can slide out: it keeps showing
 * the last row until the close animation ends.
 */
export function PeekSheet({
  row,
  prev,
  next,
  onStep,
  onClose,
}: {
  row: PeekRow | null;
  prev: PeekRow | null;
  next: PeekRow | null;
  onStep: (key: string) => void;
  onClose: () => void;
}) {
  const [last, setLast] = useState(row);
  if (row && row !== last) setLast(row);
  const shown = row ?? last;

  useEffect(() => {
    if (row) sendCounterBeacon(row.id, "view");
  }, [row?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opened row

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!row) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]")) return;
    // Only j/k: the arrow keys keep scrolling the panel (image notes are long).
    const to = event.key === "j" ? next : event.key === "k" ? prev : null;
    if (event.key === "j" || event.key === "k") event.preventDefault();
    if (to) onStep(to.key);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  if (!shown) return null;
  const first = shown.files[0];
  return (
    <Sheet
      open={Boolean(row)}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={shown.title}
      description={`${shown.subjectName} · ${shown.filesSummary}`}
      actions={
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous (k)"
            title="Previous (k)"
            disabled={!prev}
            onClick={() => prev && onStep(prev.key)}
          >
            <CaretUp size={16} aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next (j)"
            title="Next (j)"
            disabled={!next}
            onClick={() => next && onStep(next.key)}
          >
            <CaretDown size={16} aria-hidden />
          </Button>
          {first ? (
            <FullscreenButton
              target={viewerId(shown.id)}
              pdf={first.kind === "pdf"}
              shortcut={Boolean(row)}
              variant="ghost"
            />
          ) : null}
          {first?.kind === "pdf" ? (
            <DownloadButton
              resourceId={shown.id}
              url={first.url}
              filename={downloadName(shown.subjectName, shown.title, first.name)}
              variant="ghost"
              size="sm"
            />
          ) : null}
          <ButtonLink href={shown.href as Route} variant="secondary" size="sm">
            <ArrowSquareOut size={16} aria-hidden />
            Open page
          </ButtonLink>
        </>
      }
    >
      <ResourceViewer
        key={shown.id}
        files={shown.files}
        title={shown.title}
        resourceId={shown.id}
        subjectName={shown.subjectName}
        fill
      />
    </Sheet>
  );
}

/** Previous and next rows around the peeked one, within the rows shown. */
export function neighbours<T>(rows: T[], current: T | null) {
  const index = current ? rows.indexOf(current) : -1;
  return {
    prev: index > 0 ? rows[index - 1] : null,
    next: index >= 0 && index < rows.length - 1 ? rows[index + 1] : null,
  };
}
