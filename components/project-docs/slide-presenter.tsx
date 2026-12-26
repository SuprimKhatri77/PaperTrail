"use client";

import { ArrowLeft, ArrowRight, ListBullets, Note, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { type Slide, type SlideTheme } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import { type SlideFigure, SlideView } from "./slide-view";
import { useLatest } from "./undo";

/*
 * Present mode: the slides full screen on black, one at a time, moved with the
 * keys or a click. The browser's fullscreen is asked for but may be refused
 * (iOS Safari has none), and then the overlay alone does the job. The notes
 * panel is drawn on the same screen: with a mirrored projector the audience
 * sees the notes too, and a presenter window of its own is left out.
 *
 * Motion: each slide comes in with the deck's animation (theme.transition, picked
 * in the editor; none unless picked), from the side it comes from where that
 * shows. With "Build points" on (P, remembered on this device), a slide's
 * points come in one at a time: → shows the next point before the next slide,
 * ← takes one back. Points still to come keep their space, as in PowerPoint.
 * Reduced motion drops the animations and the fades (globals.css); a build still
 * shows points one by one, without the fade.
 */

const BUILD_KEY = "hh:slides-build";

/** The bulleted points on the slide now showing, in reading order (both columns of a two-column slide). */
function pointItems(root: HTMLElement | null) {
  return root ? Array.from(root.querySelectorAll<HTMLLIElement>("[data-presenter-slide] ul.sd-points > li")) : [];
}

function readBuild() {
  try {
    return localStorage.getItem(BUILD_KEY) === "on";
  } catch {
    return false;
  }
}

const controlButton =
  "inline-flex size-8 items-center justify-center text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40 disabled:hover:bg-transparent";

export function SlidePresenter({
  slides,
  theme,
  project,
  defaultKicker,
  figures,
  startIndex,
  onClose,
}: {
  slides: Slide[];
  theme?: SlideTheme;
  project: string;
  defaultKicker: string;
  figures: ReadonlyMap<string, SlideFigure>;
  startIndex: number;
  /** The slide the student stopped on. */
  onClose: (index: number) => void;
}) {
  const total = slides.length;
  // Where the show is: the slide, how many of its points are showing (a build), and which way it moved.
  const [at, setAt] = useState({ index: Math.min(Math.max(startIndex, 0), total - 1), shown: 0, by: 0 as -1 | 0 | 1 });
  const index = at.index;
  const [build, setBuild] = useState(readBuild);
  const transition = theme?.transition ?? "none";
  const [blank, setBlank] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [controls, setControls] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number>(0);
  // Where a touch began, and whether it ended as a swipe (whose click then mustn't turn the slide again).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const latest = useLatest({ index, onClose });

  const wake = () => {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControls(false), 2000);
  };

  useEffect(() => {
    root.current?.focus();
    // The controls show on opening, then go if the mouse stays still.
    hideTimer.current = window.setTimeout(() => setControls(false), 2000);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    // Esc in the browser's fullscreen only leaves it (no keydown), so leaving it after entering ends the show.
    let entered = false;
    const onFullscreen = () => {
      if (document.fullscreenElement) entered = true;
      else if (entered) latest.current.onClose(latest.current.index);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    try {
      html.requestFullscreen?.()?.catch(() => undefined);
    } catch {
      // Refused: the overlay is the whole show.
    }
    return () => {
      window.clearTimeout(hideTimer.current);
      html.style.overflow = overflow;
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (to: number) => {
    setBlank(false);
    const target = Math.min(Math.max(to, 0), total - 1);
    setAt((current) => ({
      index: target,
      shown: 0,
      by: target === current.index ? 0 : target > current.index ? 1 : -1,
    }));
  };
  // With a build on, a step first shows or hides a point; the count comes from the slide on screen.
  const step = (by: -1 | 1) => {
    setBlank(false);
    const count = build ? pointItems(root.current).length : 0;
    setAt((current) => {
      const shown = Math.min(current.shown, count);
      if (build && by === 1 && shown < count) return { ...current, shown: shown + 1, by: 0 };
      if (build && by === -1 && shown > 0) return { ...current, shown: shown - 1, by: 0 };
      const target = Math.min(Math.max(current.index + by, 0), total - 1);
      if (target === current.index) return current;
      // Back onto a slide shows all its points (Infinity: however many it has).
      return { index: target, shown: by === -1 ? Number.POSITIVE_INFINITY : 0, by };
    });
  };
  const toggleBuild = () => {
    const next = !build;
    setBuild(next);
    try {
      localStorage.setItem(BUILD_KEY, next ? "on" : "off");
    } catch {
      // Storage blocked: the choice holds for this show.
    }
  };

  // The build hides the points still to come (kept in place). A DOM attribute, so SlideView stays as it is.
  useEffect(() => {
    pointItems(root.current).forEach((item, position) => {
      if (build && position >= at.shown) item.setAttribute("data-build-hidden", "");
      else item.removeAttribute("data-build-hidden");
    });
  }, [at, build]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const onButton = event.target instanceof Element && event.target.closest("button");
      const next =
        ["ArrowRight", "ArrowDown", "PageDown"].includes(event.key) ||
        (!onButton && [" ", "Enter"].includes(event.key));
      const previous = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(event.key);
      if (next) step(1);
      else if (previous) step(-1);
      else if (event.key === "Home") go(0);
      else if (event.key === "End") go(total - 1);
      else if (event.key === "b" || event.key === ".") setBlank((current) => !current);
      else if (event.key === "n") setShowNotes((current) => !current);
      else if (event.key === "p") toggleBuild();
      else if (event.key === "Escape") latest.current.onClose(latest.current.index);
      else return;
      event.preventDefault();
      event.stopPropagation();
      wake();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
    // `step`, `go` and `toggleBuild` only set state; `build` decides what a step does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, build]);

  const slide = slides[index];
  const notes = slide?.notes?.trim();
  if (!slide) return null;

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Presenting"
      data-presenting
      tabIndex={-1}
      onMouseMove={wake}
      // On a phone: a swipe left or right turns the slide (a tap still does too), and a touch brings the controls back.
      onTouchStart={(event) => {
        const start = event.touches[0];
        touch.current = start ? { x: start.clientX, y: start.clientY } : null;
        wake();
      }}
      onTouchEnd={(event) => {
        const start = touch.current;
        const end = event.changedTouches[0];
        touch.current = null;
        if (!start || !end) return;
        const dx = end.clientX - start.x;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(end.clientY - start.y) * 1.5) return;
        swiped.current = true;
        window.setTimeout(() => (swiped.current = false), 400);
        step(dx < 0 ? 1 : -1);
      }}
      onClick={(event) => {
        if (swiped.current) return;
        if (event.target instanceof Element && event.target.closest("[data-presenter-ui]")) return;
        step(event.clientX < window.innerWidth * 0.3 ? -1 : 1);
      }}
      className={cn(
        "fixed inset-0 z-[60] flex items-center justify-center bg-black outline-none",
        !controls && "cursor-none",
      )}
    >
      <div
        key={index}
        data-presenter-slide
        className={cn(
          "presenter-slide",
          transition !== "none" && `presenter-anim-${transition}`,
          at.by === 1 && "presenter-from-next",
          at.by === -1 && "presenter-from-previous",
          build && "presenter-build",
        )}
        style={{ width: "min(100vw, calc(100dvh * 16 / 9))" }}
      >
        <SlideView
          slide={slide}
          number={index + 1}
          total={total}
          project={project}
          defaultKicker={defaultKicker}
          figure={figures.get(slide.id)}
          theme={theme}
        />
      </div>
      {blank ? <div aria-hidden className="absolute inset-0 bg-black" /> : null}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-6 hidden text-center text-xs text-white/45 portrait:max-sm:block"
      >
        Turn your phone sideways for a bigger slide
      </p>
      <p className="sr-only" aria-live="polite">
        Slide {index + 1} of {total}
      </p>

      {/* Only the notes and the bar take clicks: the rest of this strip still moves the slides. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col">
        {showNotes ? (
          <div
            data-presenter-ui
            className="pointer-events-auto max-h-[30vh] overflow-y-auto bg-black/80 px-6 py-4 text-sm leading-relaxed whitespace-pre-wrap text-white/90"
          >
            {notes || <span className="text-white/50">No notes for this slide.</span>}
          </div>
        ) : null}
        <div
          data-presenter-ui
          className={cn(
            "pointer-events-auto mx-auto mb-3 flex items-center gap-1 bg-black/60 p-1 text-white/80 transition-opacity duration-200",
            !controls && "pointer-events-none opacity-0",
          )}
        >
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => step(-1)}
            disabled={index === 0}
            className={controlButton}
          >
            <ArrowLeft size={16} aria-hidden />
          </button>
          <span className="min-w-14 px-1 text-center font-mono text-xs">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => step(1)}
            disabled={index === total - 1}
            className={controlButton}
          >
            <ArrowRight size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Build points one by one (P)"
            title="Build points one by one (P)"
            aria-pressed={build}
            onClick={toggleBuild}
            className={cn(controlButton, build && "bg-white/20 text-white")}
          >
            <ListBullets size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Notes"
            aria-pressed={showNotes}
            onClick={() => setShowNotes((current) => !current)}
            className={cn(controlButton, showNotes && "bg-white/20 text-white")}
          >
            <Note size={16} aria-hidden />
          </button>
          <button type="button" aria-label="Exit" onClick={() => onClose(index)} className={controlButton}>
            <X size={16} aria-hidden />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
