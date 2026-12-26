"use client";

import { FilmStrip } from "@phosphor-icons/react";
import { Popover } from "radix-ui";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { type SlideTheme, type SlideTransition, slideTransitions, transitionLooks } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import type { StylePreview } from "./slide-theme";
import { SlideView } from "./slide-view";

/*
 * How the slides come in when the deck is presented: none unless the student picks one. Each option shows the deck's
 * own first slide coming in that way while it is pointed at or focused (globals.css: presenter-anim-*, the classes
 * Present mode uses), and the pick goes into the PowerPoint file as its slide transition too.
 */

export function AnimationButton({
  theme,
  onChange,
  preview,
}: {
  theme: SlideTheme;
  onChange: (theme: SlideTheme) => void;
  preview?: StylePreview;
}) {
  const picked: SlideTransition = theme.transition ?? "none";
  const first = preview?.slides[0];
  return (
    <Popover.Root>
      <Tip label="How the slides come in when you present" side="bottom">
        <Popover.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="Animation" className="max-md:w-7 max-md:px-0">
            <FilmStrip size={14} aria-hidden /> <span className="hidden md:inline">Animation</span>
          </Button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 max-h-[calc(100dvh-4rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto border border-line bg-surface p-3 shadow-float animate-fade max-sm:w-[calc(100vw-1rem)]"
        >
          <fieldset>
            <legend className="mb-2 text-xs text-ink-muted">Animation</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3">
              {slideTransitions.map((each) => {
                const look = transitionLooks[each];
                const on = each === picked;
                return (
                  <button
                    key={each}
                    type="button"
                    aria-pressed={on}
                    aria-label={look.name}
                    title={look.description}
                    onClick={() => onChange({ ...theme, transition: each })}
                    className="animation-option group grid min-w-0 gap-1 text-left focus-visible:outline-none sm:gap-1.5"
                  >
                    {/* The preview's frame stays put (and clips), so a slide that slides or wipes in stays inside it. */}
                    <span
                      className={cn(
                        "block overflow-hidden bg-black outline outline-1 outline-line transition-[outline-color,outline-width] duration-150 group-hover:outline-ink/40 group-focus-visible:outline-2 group-focus-visible:outline-ink",
                        on && "outline-2 outline-ink group-hover:outline-ink",
                      )}
                    >
                      <span
                        className={cn(
                          "animation-demo block",
                          each !== "none" && `presenter-anim-${each} presenter-from-next`,
                        )}
                      >
                        {preview && first ? (
                          <SlideView
                            slide={first}
                            number={1}
                            total={preview.slides.length}
                            project={preview.label}
                            defaultKicker={preview.defaultKicker}
                            figure={preview.figures.get(first.id)}
                            theme={theme}
                          />
                        ) : (
                          <span className="block aspect-video bg-paper" />
                        )}
                      </span>
                    </span>
                    <span className={cn("truncate text-[11px] text-ink-soft sm:text-xs", on && "font-medium text-ink")}>
                      {look.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            Point at one to see it. It plays in Present mode and in the PowerPoint file. To bring a slide&apos;s points
            in one by one, press P while presenting.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
