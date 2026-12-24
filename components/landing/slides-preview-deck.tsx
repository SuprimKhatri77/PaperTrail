"use client";

import { useEffect, useRef, useState } from "react";

import { SlideView, slideCss } from "@/components/project-docs/slide-view";
import { markPresets, type Slide, type SlideTheme } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";

/*
 * The defense slides on the landing: the real slide renderer (the editor's,
 * the PDF's) showing a sample deck that moves on by itself while on screen,
 * with the highlight and the paper to try. Picking a slide or a colour stops
 * the slideshow, so it doesn't move under the visitor.
 */

const project = "Campus Lost and Found";

const deck: Slide[] = [
  {
    id: "title",
    layout: "title",
    title: project,
    points: ["Presented by Asha Rai and Bikash Thapa", "Pokhara University, BCA"],
  },
  {
    id: "problem",
    layout: "points",
    title: "Problem statement",
    points: [
      "Students lose phones, ID cards and notebooks on campus every week",
      "A notice board is the only way to find them again",
      "Most things are never claimed",
    ],
  },
  {
    id: "objectives",
    layout: "points",
    title: "Objectives",
    points: [
      "To report lost and found items in one place",
      "To match items by where and when they were lost",
      "To tell the owner as soon as there is a match",
    ],
  },
  { id: "end", layout: "end", title: "Thank you", points: ["Questions?"] },
];

const every = 3500;

/** The live preview; loaded by SlidesPreview when it nears the screen. */
export function SlidesPreviewDeck() {
  const [index, setIndex] = useState(0);
  const [theme, setTheme] = useState<SlideTheme>({ mark: markPresets[0].color, paper: "light" });
  const [playing, setPlaying] = useState(true);
  const host = useRef<HTMLDivElement>(null);

  // Moves on while on screen and playing; reduced motion keeps the first slide.
  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry?.isIntersecting) {
        timer = window.setInterval(() => setIndex((current) => (current + 1) % deck.length), every);
      }
    });
    if (host.current) observer.observe(host.current);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [playing]);

  const slide = deck[index]!;
  return (
    <div ref={host} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-6">
      <style>{slideCss}</style>
      <div className="grid gap-3">
        <SlideView
          slide={slide}
          number={index + 1}
          total={deck.length}
          project={project}
          theme={theme}
          className="shadow-float"
        />
        <div className="flex items-center gap-2" role="group" aria-label="Sample slides">
          {deck.map((each, at) => (
            <button
              key={each.id}
              type="button"
              aria-label={`Slide ${at + 1}: ${each.title}`}
              aria-current={at === index ? "true" : undefined}
              onClick={() => {
                setPlaying(false);
                setIndex(at);
              }}
              className="group flex h-6 items-center"
            >
              <span
                className={cn(
                  "block h-0.5 w-8 bg-line-strong transition-colors duration-200 group-hover:bg-ink-muted",
                  at === index && "bg-ink group-hover:bg-ink",
                )}
              />
            </button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-ink-muted">
            {String(index + 1).padStart(2, "0")} / {String(deck.length).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="grid content-start gap-5">
        <div className="grid gap-2">
          <span className="font-mono text-[11px] text-ink-muted">Try a highlight</span>
          <div className="flex flex-wrap gap-2">
            {markPresets.map((preset) => (
              <button
                key={preset.color}
                type="button"
                aria-label={preset.name}
                aria-pressed={theme.mark === preset.color}
                onClick={() => {
                  setPlaying(false);
                  setTheme((current) => ({ ...current, mark: preset.color }));
                }}
                style={{ background: `#${preset.color}` }}
                className={cn(
                  "size-6 border border-line-strong transition-transform duration-100 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  theme.mark === preset.color && "outline-2 outline-offset-2 outline-ink",
                )}
              />
            ))}
          </div>
        </div>
        <div className="grid gap-2">
          <span className="font-mono text-[11px] text-ink-muted">Paper</span>
          <div className="flex gap-4 text-[13px]">
            {(["light", "dark"] as const).map((paper) => (
              <button
                key={paper}
                type="button"
                aria-pressed={theme.paper === paper}
                onClick={() => {
                  setPlaying(false);
                  setTheme((current) => ({ ...current, paper }));
                }}
                className={cn(
                  "capitalize underline-offset-4 transition-colors",
                  theme.paper === paper ? "text-ink underline" : "text-ink-muted hover:text-ink",
                )}
              >
                {paper}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[13px] leading-relaxed text-ink-soft">
          The same slides you get: made from your report, with your project&apos;s name on top.
        </p>
      </div>
    </div>
  );
}
