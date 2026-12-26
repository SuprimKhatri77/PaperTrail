"use client";

import { Image as ImageIcon, MagnifyingGlass, Trash, X } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { pictureSplit, slideDesign, snapPointsShare } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";

/*
 * The editor's controls on the big preview's picture: what to do with the picture where it sits on the slide, the
 * frame to resize it by its corners, dragging it off the slide to remove it, and the line between the points and the
 * picture to drag. Never on the thumbnails, in Present mode or in print: the
 * slide only gets them through SlideView's `picture` and `edit`.
 */

/** What the picture on the big preview can do: take a file, open Search pictures, go. */
export type PictureControls = {
  onFile: (file: File) => Promise<unknown>;
  /** Opens or closes Search pictures beside the slide. */
  onSearch?: () => void;
  searchOpen: boolean;
  onRemove: () => void;
  /** On an empty picture: drop the picture's box, so the slide is text only (the student changed their mind). */
  onNoPicture?: () => void;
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
  // Only the icons on a small preview, or on a picture too narrow for the words (PictureOnSlide's data-compact).
  const label = "@max-xl:sr-only group-data-[compact]/picture:sr-only";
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
      {controls.onNoPicture ? (
        <Tip label="No picture on this slide">
          <button
            type="button"
            onClick={controls.onNoPicture}
            aria-label="No picture on this slide"
            className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            <X size={14} aria-hidden />
          </button>
        </Tip>
      ) : null}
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

type Box = { left: number; top: number; width: number; height: number };

/** Where an `object-fit: contain` image is drawn in its box, in pixels from the box's corner (all of it for cover). */
function drawnBox(image: HTMLImageElement, cover: boolean): Box {
  const width = image.clientWidth;
  const height = image.clientHeight;
  const { naturalWidth, naturalHeight } = image;
  if (cover || !naturalWidth || !naturalHeight) return { left: 0, top: 0, width, height };
  const scale = Math.min(width / naturalWidth, height / naturalHeight);
  const drawn = { width: naturalWidth * scale, height: naturalHeight * scale };
  return { left: (width - drawn.width) / 2, top: (height - drawn.height) / 2, ...drawn };
}

/** The four corners: where each sits on the frame, its cursor, and which way it grows the picture (x, then y). */
const corners = [
  { name: "nw", place: "left-0 top-0 cursor-nwse-resize", x: -1, y: -1 },
  { name: "ne", place: "right-0 top-0 cursor-nesw-resize", x: 1, y: -1 },
  { name: "sw", place: "left-0 bottom-0 cursor-nesw-resize", x: -1, y: 1 },
  { name: "se", place: "right-0 bottom-0 cursor-nwse-resize", x: 1, y: 1 },
] as const;

/**
 * The picture on the editor's big preview. A click selects it: a frame on the drawn picture with a handle at each
 * corner (with `resize`, on picture and text), dragged to make it bigger or smaller in its own shape, as the writer's
 * figures do. Its size is the same split as the line's: the picture's box hugs it and the points take the rest, so the
 * PDF and the PowerPoint match. Dragged with a mouse, a copy of it follows the pointer, and let go off the slide it's
 * removed (`onRemove`, which offers Undo); Escape or letting go on the slide leaves it. Touch only selects and resizes:
 * a finger on the picture still scrolls the page.
 */
export function PictureOnSlide({
  src,
  alt,
  cover = false,
  onRemove,
  resize,
  children,
}: {
  src: string;
  alt: string;
  /** The full picture slide's: it fills the slide, so it has nothing to resize. */
  cover?: boolean;
  onRemove: () => void;
  resize?: { share: number; onShare: (share: number) => void };
  /** The strip of buttons over the picture. */
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [selected, setSelected] = useState(false);
  const [frame, setFrame] = useState<Box | null>(null);
  const [sizing, setSizing] = useState(false);
  /** The copy following the pointer (on the page), and whether it's off the slide. */
  const [moving, setMoving] = useState<(Box & { outside: boolean }) | null>(null);
  const framed = selected && Boolean(resize) && !cover;

  // The drawn picture's box, for the frame and for how much room the buttons have: it follows the split, the slide's
  // size and the picture.
  useEffect(() => {
    const img = image.current;
    if (!img) return;
    const measure = () => setFrame(drawnBox(img, cover));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(img);
    img.addEventListener("load", measure);
    return () => {
      observer.disconnect();
      img.removeEventListener("load", measure);
    };
  }, [cover, src]);

  // A press anywhere else, or Escape, lets go of the picture.
  useEffect(() => {
    if (!selected) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setSelected(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(false);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", escape);
    };
  }, [selected]);

  /** A press on the picture: a click selects it; a mouse drag carries a copy, removing it if let go off the slide. */
  function press(event: React.PointerEvent<HTMLImageElement>) {
    if (event.button !== 0) return;
    if (event.pointerType === "touch") return setSelected(true);
    const img = event.currentTarget;
    // No browser image drag (that's for dropping files), and no text selected on the way.
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const page = img.getBoundingClientRect();
    const drawn = drawnBox(img, cover);
    const slide = img.closest(".sd-slide")?.getBoundingClientRect();
    let moved = false;
    let outside = false;
    const move = (next: PointerEvent) => {
      const dx = next.clientX - start.x;
      const dy = next.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      outside = Boolean(
        slide &&
        (next.clientX < slide.left ||
          next.clientX > slide.right ||
          next.clientY < slide.top ||
          next.clientY > slide.bottom),
      );
      setMoving({
        left: page.left + drawn.left + dx,
        top: page.top + drawn.top + dy,
        width: drawn.width,
        height: drawn.height,
        outside,
      });
    };
    const stop = (remove: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape, true);
      setMoving(null);
      if (remove) onRemove();
    };
    const up = () => {
      if (!moved) setSelected(true);
      stop(moved && outside);
    };
    const cancel = () => stop(false);
    const escape = (key: KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.stopPropagation();
      stop(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape, true);
  }

  /**
   * A corner dragged: the picture grows the way the pointer goes (whichever of across or down moves it more), up to
   * the body's height, and its box hugs it: the split is the points' share of what's left.
   */
  function grab(event: React.PointerEvent<HTMLSpanElement>, corner: (typeof corners)[number]) {
    const img = image.current;
    const body = img?.closest(".sd-body")?.getBoundingClientRect();
    if (event.button !== 0 || !img || !body || !resize) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    setSizing(true);
    const start = { x: event.clientX, y: event.clientY, ...drawnBox(img, cover) };
    const aspect =
      img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : start.width / start.height;
    const tallest = img.clientHeight * aspect;
    const gap = slideDesign.picture.gap / slideDesign.textWidth;
    let last = resize.share;
    const move = (next: PointerEvent) => {
      const across = start.width + corner.x * (next.clientX - start.x);
      const down = (start.height + corner.y * (next.clientY - start.y)) * aspect;
      const wide = Math.abs(across - start.width) >= Math.abs(down - start.width) ? across : down;
      const share = snapPointsShare(1 - gap - Math.min(wide, tallest) / body.width);
      if (share === last) return;
      last = share;
      resize.onShare(share);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      setSizing(false);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  const pictureShare = resize ? Math.round((1 - resize.share) * 100) : 0;
  return (
    <div
      ref={root}
      className="group/picture relative size-full"
      data-compact={frame && frame.width < 380 ? "" : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob URL made in the browser */}
      <img
        ref={image}
        src={src}
        alt={alt}
        draggable={false}
        onPointerDown={press}
        className={cn("sd-image cursor-grab active:cursor-grabbing", cover && "sd-image-cover", moving && "opacity-30")}
      />
      {framed && frame ? (
        <div
          aria-hidden
          className="pointer-events-none absolute border border-ink"
          style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
        >
          <span
            className={cn(
              "absolute bottom-1.5 left-1/2 -translate-x-1/2 bg-ink px-1.5 py-0.5 font-mono text-[10px] text-surface transition-opacity",
              !sizing && "opacity-80",
            )}
          >
            {pictureShare}%
          </span>
          {corners.map((corner) => (
            <span
              key={corner.name}
              data-handle={corner.name}
              onPointerDown={(event) => grab(event, corner)}
              className={cn(
                "pointer-events-auto absolute size-3 touch-none border border-ink bg-surface",
                corner.place,
              )}
            />
          ))}
        </div>
      ) : null}
      {moving ? null : framed && frame ? (
        // While framed, the buttons sit inside the frame, clear of its corner handles.
        <div
          className="pointer-events-none absolute [&>*]:pointer-events-auto"
          style={{ left: frame.left + 8, top: frame.top + 8, width: frame.width - 16, height: frame.height - 16 }}
        >
          {children}
        </div>
      ) : (
        children
      )}
      {moving
        ? createPortal(
            <div
              aria-hidden
              className={cn(
                "pointer-events-none fixed z-[70] shadow-float transition-opacity duration-150",
                moving.outside && "opacity-50",
              )}
              style={{ left: moving.left, top: moving.top, width: moving.width, height: moving.height }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the same blob URL, following the pointer */}
              <img src={src} alt="" className="size-full object-cover" />
              {moving.outside ? (
                <span className="absolute top-1/2 left-1/2 -translate-1/2 bg-ink px-2 py-1 text-xs whitespace-nowrap text-surface">
                  Let go to remove
                </span>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
