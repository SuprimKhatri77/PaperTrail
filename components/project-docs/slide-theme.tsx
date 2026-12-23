"use client";

import { Palette } from "@phosphor-icons/react";
import { Popover } from "radix-ui";

import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Tip } from "@/components/ui/tooltip";
import { markPattern, markPresets, type SlideTheme } from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";

/*
 * The deck's look: the colour behind the project's name (and the first and
 * last slides' titles) and the paper, light or dark. The slide behind the
 * popover follows as the student picks.
 */

const swatch =
  "size-6 shrink-0 cursor-pointer border border-line-strong transition-transform duration-100 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function ThemeButton({ theme, onChange }: { theme: SlideTheme; onChange: (theme: SlideTheme) => void }) {
  const custom = !markPresets.some((preset) => preset.color === theme.mark);
  return (
    <Popover.Root>
      <Tip label="Colours of the slides" side="bottom">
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
          className="z-50 w-64 border border-line bg-surface p-3 shadow-float animate-fade"
        >
          <p className="mb-2 text-xs text-ink-muted">Highlight</p>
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
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
