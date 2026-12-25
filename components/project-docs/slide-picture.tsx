"use client";

import { Image as ImageIcon, MagnifyingGlass, Trash } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { pictureSplit, slideDesign, snapPointsShare } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";

/*
 * The editor's controls on the big preview's picture: what to do with the picture where it sits on the slide, and
 * the line between the points and the picture to drag. Never on the thumbnails, in Present mode or in print: the
 * slide only gets them through SlideView's `picture` and `edit`.
 */

/** What the picture on the big preview can do: take a file, open Search pictures, go. */
export type PictureControls = {
  onFile: (file: File) => Promise<unknown>;
  /** Opens or closes Search pictures beside the slide. */
  onSearch?: () => void;
  searchOpen: boolean;
  onRemove: () => void;
  /** The Search pictures button's id, so closing the panel can hand the focus back to it. */
  searchId?: string;
};

/**
 * On an empty picture: what it should show, Choose a picture and Search pictures, and a line on dropping or pasting. On a picture:
 * Replace, Search and Remove in a strip over its corner, shown while the pointer or the focus is on the picture.
 * The buttons keep the editor's own size (not the slide's), and say only their icon on a small preview.
 */
export function PictureActions({
  controls,
  filled,
  described = "",
}: {
  controls: PictureControls;
  filled: boolean;
  /** What the student said the picture shows: the empty box still says it, above the buttons. */
  described?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function give(file: File) {
    setBusy(true);
    try {
      await controls.onFile(file);
    } finally {
      setBusy(false);
    }
  }
  const label = "@max-xl:sr-only";
  const buttons = (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void give(file);
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        pending={busy}
        onClick={() => input.current?.click()}
        aria-label={filled ? "Replace picture" : "Choose a picture"}
      >
        <ImageIcon size={14} aria-hidden /> <span className={label}>{filled ? "Replace" : "Choose a picture"}</span>
      </Button>
      {controls.onSearch ? (
        <Button
          id={controls.searchId}
          variant={controls.searchOpen ? "primary" : "secondary"}
          size="sm"
          disabled={busy}
          onClick={controls.onSearch}
          aria-expanded={controls.searchOpen}
          aria-label="Search pictures"
        >
          <MagnifyingGlass size={14} aria-hidden /> <span className={label}>Search pictures</span>
        </Button>
      ) : null}
      {filled ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={controls.onRemove}
          aria-label="Remove picture"
          className="hover:text-danger"
        >
          <Trash size={14} aria-hidden /> <span className={label}>Remove</span>
        </Button>
      ) : null}
    </>
  );
  if (filled) {
    return (
      <div className="absolute top-2 right-2 flex gap-1.5 opacity-0 transition-opacity duration-150 group-hover/picture:opacity-100 group-focus-within/picture:opacity-100 pointer-coarse:opacity-100">
        {buttons}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
      {described ? <p className="text-sm text-ink-soft @max-xl:hidden">[image: {described}]</p> : null}
      <div className="flex flex-wrap justify-center gap-2">{buttons}</div>
      <p className="text-xs text-ink-muted @max-xl:hidden">or drop or paste one here</p>
    </div>
  );
}

/**
 * The line between the points and the picture, to drag (or move with the arrow keys) for a bigger or smaller
 * picture. It sits in the gap between them, in the slide's body, and snaps to pictureSplit's steps.
 */
export function SplitHandle({ share, onShare }: { share: number; onShare: (share: number) => void }) {
  const [dragging, setDragging] = useState(false);
  const { textWidth, picture } = slideDesign;
  // Where the gap's middle is, as a share of the body's width.
  const at = (share * textWidth + picture.gap / 2) / textWidth;

  /** The split under the pointer: the gap's middle follows it. */
  function shareAt(clientX: number, body: DOMRect) {
    const inches = ((clientX - body.left) / body.width) * textWidth;
    return snapPointsShare((inches - picture.gap / 2) / textWidth);
  }

  function set(next: number) {
    const snapped = snapPointsShare(next);
    if (snapped !== share) onShare(snapped);
  }

  const pictureShare = Math.round((1 - share) * 100);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Picture size"
      aria-valuemin={Math.round((1 - pictureSplit.max) * 100)}
      aria-valuemax={Math.round((1 - pictureSplit.min) * 100)}
      aria-valuenow={pictureShare}
      aria-valuetext={`The picture takes ${pictureShare}% of the width`}
      tabIndex={0}
      title="Drag to resize the picture"
      className={cn(
        "group/split absolute top-0 bottom-0 z-10 flex w-4 -translate-x-1/2 cursor-col-resize touch-none justify-center outline-none",
        "opacity-0 transition-opacity duration-150 group-hover/slide:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
        dragging && "opacity-100",
      )}
      style={{ left: `${at * 100}%` }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        if (!dragging) return;
        const body = event.currentTarget.parentElement?.getBoundingClientRect();
        if (body) set(shareAt(event.clientX, body));
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={(event) => {
        // Right gives the points more room (a smaller picture), as the line moves right.
        const moves: Record<string, number> = {
          ArrowLeft: share - pictureSplit.step,
          ArrowRight: share + pictureSplit.step,
          Home: pictureSplit.min,
          End: pictureSplit.max,
        };
        if (!(event.key in moves)) return;
        event.preventDefault();
        set(moves[event.key]);
      }}
    >
      <span
        aria-hidden
        className={cn(
          "h-full w-px bg-ink/30 transition-colors group-hover/split:bg-ink group-focus-visible/split:bg-ink",
          dragging && "bg-ink",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "absolute top-1/2 h-8 w-1.5 -translate-y-1/2 border border-ink/40 bg-surface transition-colors group-hover/split:border-ink group-focus-visible/split:border-ink",
          dragging && "border-ink",
        )}
      />
    </div>
  );
}
