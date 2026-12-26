"use client";

import { CheckCircle, LockSimple } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { ToolGlyph } from "@/components/file-tools/tool-glyph";
import type { FileToolSlug } from "@/lib/file-tools/catalog";
import { cn } from "@/lib/utils";

/*
 * The showcase hero's picture: a small tool window playing three tools in turn (a photo shrinking under a form's
 * limit, photos becoming one PDF, a photo cropped to the IOE size), each with the drawing from its tile and the
 * line its result panel would say. It plays two rounds and stops (no timer left running on a page read for long);
 * the tabs pick a scene by hand. It starts on the finished state, which is also all reduced motion sees.
 */

type Scene = {
  slug: FileToolSlug;
  tab: string;
  path: string;
  file: string;
  before: string;
  after: string;
  /** The after-bar's share of the before-bar, for a size change; none for the others. */
  ratio?: number;
  done: string;
};

const scenes: Scene[] = [
  {
    slug: "compress-image",
    tab: "Compress",
    path: "/tools/compress-image",
    file: "IMG_2041.jpg",
    before: "4.2 MB",
    after: "196 KB",
    ratio: 196 / (4.2 * 1024),
    done: "Under 200 KB, ready for the form.",
  },
  {
    slug: "image-to-pdf",
    tab: "Photos to PDF",
    path: "/tools/image-to-pdf",
    file: "page-1.jpg, page-2.jpg, page-3.jpg",
    before: "3 photos",
    after: "assignment.pdf",
    done: "One PDF, 3 pages on A4.",
  },
  {
    slug: "crop-image",
    tab: "Crop",
    path: "/tools/crop-image",
    file: "IMG_2041.jpg",
    before: "4032 × 3024",
    after: "300 × 350 px",
    done: "Cut to the IOE entrance photo size.",
  },
];

const ROUNDS = 2;

export function HeroDesk() {
  // `on` is the after state. Starting there means the server's HTML, and reduced motion, show a finished result.
  const [scene, setScene] = useState({ index: 0, on: true, shown: 1, auto: true });
  const current = scenes[scene.index]!;

  useEffect(() => {
    if (!scene.on) {
      // A beat on the before state, then the tool "runs".
      const timer = window.setTimeout(() => setScene((value) => ({ ...value, on: true })), 550);
      return () => window.clearTimeout(timer);
    }
    if (!scene.auto || scene.shown >= scenes.length * ROUNDS) return;
    const timer = window.setTimeout(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setScene((value) => ({
        index: (value.index + 1) % scenes.length,
        on: false,
        shown: value.shown + 1,
        auto: true,
      }));
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [scene]);

  return (
    <div className="min-w-0 border border-lp-line bg-paper text-left shadow-[0_1px_0_var(--color-lp-line),0_18px_40px_-28px_rgb(0_0_0/0.35)]">
      <div className="flex items-center justify-between gap-3 border-b border-lp-line bg-lp-panel px-3 py-2 font-mono text-[11px] text-ink-muted">
        <span className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2 border border-ink/30" />
          <span className="size-2 border border-ink/30" />
          <span className="size-2 border border-ink/30" />
        </span>
        <span className="min-w-0 truncate" aria-hidden>
          hernehoraa.com{current.path}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <LockSimple size={11} aria-hidden />
          on this device
        </span>
      </div>

      <div aria-hidden data-glyph-on={scene.on} className="lp-hatch relative border-b border-lp-line">
        <ToolGlyph key={current.slug} slug={current.slug} className="mx-auto h-44 w-64 sm:h-48 sm:w-72" />
      </div>

      <div aria-hidden className="grid gap-3 p-4">
        <p className="truncate font-mono text-[11.5px] text-ink-muted">{current.file}</p>
        {current.ratio ? (
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 font-mono text-[11.5px]">
            <span className="text-ink-muted">Before</span>
            <span className="h-2 bg-ink-muted/35" />
            <span className="text-right text-ink-muted">{current.before}</span>
            <span className="text-ink-muted">After</span>
            <span className="h-2 bg-lp-line/60">
              <span
                className="block h-full bg-success transition-[width] duration-900 ease-out motion-reduce:transition-none"
                style={{ width: scene.on ? `${Math.max(3, current.ratio * 100)}%` : "100%" }}
              />
            </span>
            <span className={cn("text-right transition-colors", scene.on ? "font-medium text-ink" : "text-ink-muted")}>
              {scene.on ? current.after : current.before}
            </span>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-mono text-[12px]">
            <span
              className={cn("transition-colors duration-300", scene.on ? "text-ink-muted line-through" : "text-ink")}
            >
              {current.before}
            </span>
            <span className="text-ink-muted">→</span>
            <span
              className={cn(
                "transition-[opacity,transform] duration-300 ease-out",
                scene.on ? "translate-x-0 font-medium text-ink opacity-100" : "-translate-x-1 opacity-0",
              )}
            >
              {current.after}
            </span>
          </p>
        )}
        <p
          className={cn(
            "flex items-center gap-1.5 text-[13.5px] text-ink transition-[opacity,transform] duration-300 ease-out",
            scene.on ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
          )}
        >
          <CheckCircle size={15} weight="fill" className="shrink-0 text-success" />
          {current.done}
        </p>
      </div>

      <div className="grid grid-cols-3 border-t border-lp-line" role="group" aria-label="Show a tool">
        {scenes.map((item, index) => (
          <button
            key={item.slug}
            type="button"
            aria-pressed={index === scene.index}
            onClick={() => setScene({ index, on: false, shown: 0, auto: false })}
            className={cn(
              "relative border-r border-lp-line px-2 py-2.5 text-[12.5px] transition-colors last:border-r-0",
              index === scene.index ? "text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            {item.tab}
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-0 -top-px h-0.5 origin-left bg-ink transition-transform duration-300 ease-out",
                index === scene.index ? "scale-x-100" : "scale-x-0",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
