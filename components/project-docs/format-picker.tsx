"use client";

import { CaretDown, CaretRight, Check } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";
import { type ComponentProps, type ReactNode, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DocKind } from "@/lib/project-docs/model";
import { formatGroupsFor, formatLabel, type UniversityKey, universities } from "@/lib/project-docs/universities";
import { HoverGlide } from "@/components/ui/hover-glide";

/*
 * Picking the format a document is written in: the university, then its
 * programme. The start screen picks the new document's format with tiles
 * (start-screen.tsx); in the writer, a menu switches the open one.
 */

/** The university's format for the same programme (BCA to BCA), else its first; among those with `kind`. */
export function sameProgramme(from: UniversityKey, university: string, kind: DocKind): UniversityKey {
  const formats = formatGroupsFor(kind).find((group) => group.name === university)?.formats ?? [from];
  return formats.find((key) => universities[key].programme === universities[from].programme) ?? formats[0];
}

/**
 * The open document's format as a menu: the universities, each opening its programs; picking one switches the
 * document straight away (the writing stays, and the editor offers Undo). `trigger` is the button that opens it: the
 * format button in the top bar, or Change by the University field.
 */
export function FormatMenu({
  current,
  kind,
  onSwitch,
  trigger,
  align = "start",
}: {
  current: UniversityKey;
  /** The open document's kind: only the formats that have it are offered (the internship report's are fewer). */
  kind: DocKind;
  onSwitch: (to: UniversityKey) => void;
  trigger: ReactNode;
  align?: "start" | "end";
}) {
  const at = universities[current].name;
  const formatGroups = formatGroupsFor(kind);
  // A submenu needs room beside the menu; a phone has none, so there the programs list under each university.
  const nested = useWide();
  const pick = (to: string) => onSwitch(to as UniversityKey);
  const programs = (formats: UniversityKey[]) =>
    formats.map((key) => (
      <DropdownMenu.RadioItem key={key} value={key} className={cn(item, "gap-2.5")}>
        <span className="grid size-4 shrink-0 place-items-center self-start pt-0.5">
          <DropdownMenu.ItemIndicator>
            <Check size={13} weight="bold" aria-hidden />
          </DropdownMenu.ItemIndicator>
        </span>
        <span className="min-w-0">
          <span className="block">{universities[key].programme}</span>
          <span className="block text-xs text-ink-muted">{universities[key].programmeName}</span>
        </span>
      </DropdownMenu.RadioItem>
    ));
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={4} collisionPadding={8} className={cn(panel, "w-64")}>
          <HoverGlide items='[role^="menuitem"]'>
            {nested ? (
              <>
                <DropdownMenu.Label className={label}>University</DropdownMenu.Label>
                {formatGroups.map((group) => (
                  <DropdownMenu.Sub key={group.name}>
                    <DropdownMenu.SubTrigger className={cn(item, "gap-2.5")}>
                      <span className="grid size-4 shrink-0 place-items-center self-start pt-0.5">
                        {group.name === at ? <Check size={13} weight="bold" aria-label="Current" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{group.name}</span>
                        <span className="block text-xs text-ink-muted">
                          {group.formats.map((key) => universities[key].programme).join(", ")}
                        </span>
                      </span>
                      <CaretRight size={12} aria-hidden className="shrink-0 text-ink-muted" />
                    </DropdownMenu.SubTrigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.SubContent
                        sideOffset={4}
                        alignOffset={-4}
                        collisionPadding={8}
                        className={cn(panel, "w-72")}
                      >
                        <HoverGlide items='[role^="menuitem"]'>
                          <DropdownMenu.Label className={label}>Program</DropdownMenu.Label>
                          <DropdownMenu.RadioGroup value={current} onValueChange={pick}>
                            {programs(group.formats)}
                          </DropdownMenu.RadioGroup>
                        </HoverGlide>
                      </DropdownMenu.SubContent>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Sub>
                ))}
              </>
            ) : (
              <DropdownMenu.RadioGroup value={current} onValueChange={pick}>
                {formatGroups.map((group, index) => (
                  <DropdownMenu.Group key={group.name}>
                    {index ? <DropdownMenu.Separator className="my-1 h-px bg-line" /> : null}
                    <DropdownMenu.Label className={label}>{group.name}</DropdownMenu.Label>
                    {programs(group.formats)}
                  </DropdownMenu.Group>
                ))}
              </DropdownMenu.RadioGroup>
            )}
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <p className="px-2.5 py-1.5 text-xs leading-snug text-ink-muted">
              Your writing stays. For the new format&rsquo;s own chapters, use New after switching.
            </p>
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Whether the window is at least sm (640px) wide; on the server, as if it were. */
function useWide() {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia("(min-width: 640px)");
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => true,
  );
}

const label = "px-2.5 pt-1.5 pb-1 font-mono text-[11px] text-ink-muted";
const panel = "z-50 border border-line bg-surface p-1 shadow-float animate-fade";
const item =
  "flex cursor-default items-center px-2.5 py-2 text-[13px] text-ink outline-none data-[state=open]:bg-sunken";

/** The open document's format, as the top bar's button that opens FormatMenu. */
export function FormatButton({
  current,
  className,
  ...props
}: ComponentProps<typeof Button> & { current: UniversityKey }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Format: ${formatLabel(current)}. Change`}
      className={cn("gap-1", className)}
      {...props}
    >
      <span className="whitespace-nowrap">{formatLabel(current)}</span>
      <CaretDown size={12} aria-hidden className="text-ink-muted" />
    </Button>
  );
}
