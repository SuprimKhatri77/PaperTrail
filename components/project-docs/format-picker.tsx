"use client";

import { CaretDown } from "@phosphor-icons/react";
import { AlertDialog } from "radix-ui";
import { useState } from "react";

import { Corners } from "@/components/landing/frame";
import { Button } from "@/components/ui/button";
import { type Choice, ChoiceGroup } from "@/components/ui/choice-group";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { DocKind } from "@/lib/project-docs/model";
import { formatGroups, formatLabel, type UniversityKey, universities } from "@/lib/project-docs/universities";

/*
 * Picking the format a document is written in: the university, then its
 * programme. On the start screen it picks the new document's format; in the
 * writer, the format button switches the open one.
 */

const universityChoices: Choice<string>[] = formatGroups.map((group) => ({
  value: group.name,
  label: group.name,
  hint: group.formats.map((key) => universities[key].programme).join(", "),
}));

/** The university's format for the same programme (BCA to BCA), else its first. */
function sameProgramme(from: UniversityKey, university: string): UniversityKey {
  const formats = formatGroups.find((group) => group.name === university)?.formats ?? [from];
  return formats.find((key) => universities[key].programme === universities[from].programme) ?? formats[0];
}

/** The university, then its programmes, as two rows of radios. */
export function FormatPicker({
  value,
  onChange,
  size = "md",
  name = "format",
  className,
}: {
  value: UniversityKey;
  onChange: (value: UniversityKey) => void;
  size?: "sm" | "md";
  name?: string;
  className?: string;
}) {
  const format = universities[value];
  const group = formatGroups.find((item) => item.name === format.name) ?? formatGroups[0];
  const programmes: Choice<UniversityKey>[] = group.formats.map((key) => ({
    value: key,
    label: universities[key].programme,
    hint: `${universities[key].programmeName}, ${universities[key].faculty}`,
  }));
  return (
    <div className={className}>
      <ChoiceGroup<string>
        name={`${name}-university`}
        legend="University"
        options={universityChoices}
        value={format.name}
        onChange={(university) => onChange(sameProgramme(value, university))}
        size={size}
      />
      <ChoiceGroup<UniversityKey>
        name={`${name}-programme`}
        legend="Program"
        options={programmes}
        value={value}
        onChange={onChange}
        size={size}
        className="mt-6"
      />
    </div>
  );
}

/** The open document's format, as a button that opens the dialog to switch it (FormatDialog). */
export function FormatButton({
  current,
  onOpen,
  className,
}: {
  current: UniversityKey;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <Tip label="The university and program whose format the pages follow" side="bottom">
      <Button
        variant="ghost"
        size="sm"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={`Format: ${formatLabel(current)}. Change`}
        className={cn("gap-1", className)}
      >
        <span className="whitespace-nowrap">{formatLabel(current)}</span>
        <CaretDown size={12} aria-hidden className="text-ink-muted" />
      </Button>
    </Tip>
  );
}

/**
 * The dialog that switches the open document's format. Its open state is the editor's, so the format buttons, the
 * details form and a link to another format all open it, each with the format it starts on picked.
 */
export function FormatDialog({
  kind,
  current,
  open,
  onClose,
  onSwitch,
}: {
  kind: DocKind;
  current: UniversityKey;
  /** The format picked when the dialog opens (the current one, or one a link asks for), or null when it's closed. */
  open: UniversityKey | null;
  onClose: () => void;
  onSwitch: (to: UniversityKey) => void;
}) {
  return (
    <AlertDialog.Root open={open !== null} onOpenChange={(next) => !next && onClose()}>
      {open !== null ? (
        <SwitchDialog
          key={open}
          kind={kind}
          current={current}
          initial={open}
          onSwitch={(to) => {
            onClose();
            if (to !== current) onSwitch(to);
          }}
        />
      ) : null}
    </AlertDialog.Root>
  );
}

function SwitchDialog({
  kind,
  current,
  initial,
  onSwitch,
}: {
  kind: DocKind;
  current: UniversityKey;
  initial: UniversityKey;
  onSwitch: (to: UniversityKey) => void;
}) {
  const [picked, setPicked] = useState(initial);
  return (
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
      <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-line-strong bg-surface p-6 shadow-float animate-fade">
        <Corners />
        <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">Change the format</AlertDialog.Title>
        <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
          The cover, the {kind === "report" ? "letters" : "headings"} and the page layout change to the new format. Your
          writing and whatever you typed on the cover stay. For its own chapters, use New after switching.
        </AlertDialog.Description>
        <FormatPicker value={picked} onChange={setPicked} name="switch-format" className="mt-5" />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <AlertDialog.Cancel asChild>
            <Button variant="secondary">Keep {formatLabel(current)}</Button>
          </AlertDialog.Cancel>
          <AlertDialog.Action asChild>
            <Button disabled={picked === current} onClick={() => onSwitch(picked)}>
              Switch to {formatLabel(picked)}
            </Button>
          </AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  );
}
