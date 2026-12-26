"use client";

import { Palette, X } from "@phosphor-icons/react";
import { Dialog, Popover } from "radix-ui";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Tip } from "@/components/ui/tooltip";
import {
  gallerySlides,
  markPattern,
  markPresets,
  type Slide,
  type SlideStyle,
  slideStyles,
  styleLooks,
  type SlideTheme,
} from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import { type SlideFigure, SlideView } from "./slide-view";

/*
 * The deck's look: its style (each shown on the deck's own first slide), the
 * accent colour (the highlight behind the title, or the style's band, bar
 * or filled slides) and the paper, light or dark. The slide behind the
 * popover follows as the student picks.
 */

const swatch =
  "size-6 shrink-0 cursor-pointer border border-line-strong transition-transform duration-100 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** The deck the styles are shown on: its own slides (and their figures), with its label and title slide line. */
export type StylePreview = {
  slides: Slide[];
  figures: ReadonlyMap<string, SlideFigure>;
  label: string;
  defaultKicker: string;
};

const paperOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

export function ThemeButton({
  theme,
  onChange,
  preview,
}: {
  theme: SlideTheme;
  onChange: (theme: SlideTheme) => void;
  preview?: StylePreview;
}) {
  const style = theme.style ?? "paper";
  const custom = !markPresets.some((preset) => preset.color === theme.mark);
  const [open, setOpen] = useState(false);
  const [gallery, setGallery] = useState(false);
  const first = preview?.slides[0];
  return (
    <>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Tip label="Style and colours of the slides" side="bottom">
          <Popover.Trigger asChild>
            <Button variant="ghost" size="sm" aria-label="Theme" className="max-md:w-7 max-md:px-0">
              <Palette size={14} aria-hidden /> <span className="hidden md:inline">Theme</span>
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
              <legend className="mb-2 text-xs text-ink-muted">Style</legend>
              {/* Four small ones a row on a phone, so the colours and paper below fit without scrolling. */}
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-2 sm:gap-3">
                {slideStyles.map((each) => {
                  const look = styleLooks[each];
                  const picked = each === style;
                  return (
                    <button
                      key={each}
                      type="button"
                      aria-pressed={picked}
                      aria-label={look.name}
                      title={look.description}
                      onClick={() => onChange({ ...theme, style: each })}
                      className="group grid min-w-0 gap-1 text-left focus-visible:outline-none sm:gap-1.5"
                    >
                      <span
                        className={cn(
                          "block outline outline-1 outline-line transition-[outline-color,outline-width] duration-150 group-hover:outline-ink/40 group-focus-visible:outline-2 group-focus-visible:outline-ink",
                          picked && "outline-2 outline-ink group-hover:outline-ink",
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
                            theme={{ ...theme, style: each }}
                          />
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "truncate text-[11px] text-ink-soft sm:text-xs",
                          picked && "font-medium text-ink",
                        )}
                      >
                        {look.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {preview ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setGallery(true);
                }}
                className="mt-3 cursor-pointer text-xs text-ink-soft underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                See every style on your slides
              </button>
            ) : null}
            <p className="mt-4 mb-2 text-xs text-ink-muted">Colour</p>
            <div className="flex flex-wrap gap-2">
              {markPresets.map((preset) => (
                <button
                  key={preset.color}
                  type="button"
                  aria-label={preset.name}
                  aria-pressed={theme.mark === preset.color}
                  onClick={() => onChange({ ...theme, mark: preset.color })}
                  style={{ background: `#${preset.color}` }}
                  className={cn(swatch, theme.mark === preset.color && "outline-2 outline-offset-2 outline-ink")}
                />
              ))}
              {/* The own pick: a rainbow until one is chosen, then that colour (the native swatch would just repeat the current one). */}
              <label
                title="Your own colour"
                style={{
                  background: custom
                    ? `#${theme.mark}`
                    : "conic-gradient(#f87171, #facc15, #4ade80, #38bdf8, #a78bfa, #f472b6, #f87171)",
                }}
                className={cn(
                  swatch,
                  "relative has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
                  custom && "outline-2 outline-offset-2 outline-ink",
                )}
              >
                <input
                  type="color"
                  aria-label="Your own colour"
                  value={`#${theme.mark.toLowerCase()}`}
                  onChange={(event) => {
                    const color = event.target.value.replace("#", "").toUpperCase();
                    if (markPattern.test(color)) onChange({ ...theme, mark: color });
                  }}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
              </label>
            </div>
            <ChoiceGroup
              name="slide-paper"
              legend="Paper"
              size="sm"
              className="mt-4"
              value={theme.paper}
              onChange={(paper) => onChange({ ...theme, paper })}
              options={[...paperOptions]}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {preview ? (
        <StyleGallery open={gallery} onOpenChange={setGallery} theme={theme} onChange={onChange} preview={preview} />
      ) : null}
    </>
  );
}

/**
 * Every style on the student's own slides: one row a style, three of the deck's slides in it (gallerySlides), in the
 * deck's colour and paper. A row applies its style and the dialog stays open, so styles can be compared one after
 * the other with the slide behind changing; the paper is chosen here too, to see each style on both.
 */
function StyleGallery({
  open,
  onOpenChange,
  theme,
  onChange,
  preview,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: SlideTheme;
  onChange: (theme: SlideTheme) => void;
  preview: StylePreview;
}) {
  const style = theme.style ?? "paper";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-4rem)] w-[min(94vw,64rem)] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden border border-line-strong bg-surface p-5 shadow-float animate-fade sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-medium tracking-[-0.01em]">Styles</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="sm" aria-label="Close">
                <X size={14} aria-hidden />
              </Button>
            </Dialog.Close>
          </div>
          <ChoiceGroup
            name="gallery-paper"
            legend="Paper"
            size="sm"
            value={theme.paper}
            onChange={(paper) => onChange({ ...theme, paper })}
            options={[...paperOptions]}
          />
          {/* Mounted only while open: 8 styles of 3 slides each is 24 slides to draw. */}
          {open ? <GalleryRows style={style} theme={theme} onChange={onChange} preview={preview} /> : null}
          <div className="flex justify-end">
            <Dialog.Close asChild>
              <Button variant="secondary">Done</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function GalleryRows({
  style,
  theme,
  onChange,
  preview,
}: {
  style: SlideStyle;
  theme: SlideTheme;
  onChange: (theme: SlideTheme) => void;
  preview: StylePreview;
}) {
  const shown = gallerySlides(preview.slides);
  return (
    <div className="-mx-1 grid min-h-0 content-start gap-4 overflow-y-auto overflow-x-hidden p-1">
      {slideStyles.map((each) => {
        const look = styleLooks[each];
        const picked = each === style;
        return (
          <button
            key={each}
            type="button"
            aria-pressed={picked}
            aria-label={look.name}
            onClick={() => onChange({ ...theme, style: each })}
            className={cn(
              "group grid min-w-0 cursor-pointer gap-3 p-2 text-left outline outline-1 outline-line transition-[outline-color,outline-width] duration-150 hover:outline-ink/40 focus-visible:outline-2 focus-visible:outline-ink md:grid-cols-[12rem_minmax(0,1fr)] md:gap-5",
              picked && "outline-2 outline-ink hover:outline-ink",
            )}
          >
            <span className="grid content-start gap-1">
              <span className={cn("text-sm text-ink-soft", picked && "font-medium text-ink")}>{look.name}</span>
              <span className="text-xs leading-relaxed text-ink-muted">{look.description}</span>
            </span>
            <span inert aria-hidden className="grid grid-cols-3 gap-2 md:gap-3">
              {shown.map((slide) => (
                <span key={slide.id} className="block min-w-0 outline outline-1 outline-line">
                  <SlideView
                    slide={slide}
                    number={preview.slides.indexOf(slide) + 1}
                    total={preview.slides.length}
                    project={preview.label}
                    defaultKicker={preview.defaultKicker}
                    figure={preview.figures.get(slide.id)}
                    theme={{ ...theme, style: each }}
                  />
                </span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
