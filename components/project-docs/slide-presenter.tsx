"use client";

import { ArrowLeft, ArrowRight, Note, X } from "@phosphor-icons/react";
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
 */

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
  const [index, setIndex] = useState(Math.min(Math.max(startIndex, 0), total - 1));
  const [blank, setBlank] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [controls, setControls] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number>(0);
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
    setIndex(Math.min(Math.max(to, 0), total - 1));
  };
  const step = (by: -1 | 1) => {
    setBlank(false);
    setIndex((current) => Math.min(Math.max(current + by, 0), total - 1));
  };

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
      else if (event.key === "Escape") latest.current.onClose(latest.current.index);
      else return;
      event.preventDefault();
      event.stopPropagation();
      wake();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
    // `step` and `go` only set state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  const slide = slides[index];
  const notes = slide?.notes?.trim();
  if (!slide) return null;

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Presenting"
      tabIndex={-1}
      onMouseMove={wake}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("[data-presenter-ui]")) return;
        step(event.clientX < window.innerWidth * 0.3 ? -1 : 1);
      }}
      className={cn(
        "fixed inset-0 z-[60] flex items-center justify-center bg-black outline-none",
        !controls && "cursor-none",
      )}
    >
      <div style={{ width: "min(100vw, calc(100dvh * 16 / 9))" }}>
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
