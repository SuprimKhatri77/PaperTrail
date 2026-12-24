"use client";

import { CaretDown, Check } from "@phosphor-icons/react";
import { Select } from "radix-ui";

import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";

export type DropdownOption = { value: string; label: string };
export type DropdownGroup = { label: string; options: DropdownOption[] };

/** The closed look of a toolbar filter (shared with SearchSelect): darker border once a filter is set. */
export function filterTriggerClasses(active: boolean, className?: string) {
  return cn(
    "group inline-flex h-8 max-w-full min-w-0 items-center gap-1.5 border bg-paper pr-2 pl-2.5 text-xs transition-colors outline-none",
    "hover:border-ink/30 focus-visible:border-ink/40 focus-visible:ring-3 focus-visible:ring-ink/10",
    active ? "border-ink/40 text-ink" : "border-line-strong text-ink-soft",
    className,
  );
}

// Radix Select can't use "" as an item value, so "no filter" travels as this.
const ALL = "__all";

/**
 * A filter dropdown for table toolbars, in the site's look: square, hairline
 * border, the label in mono before the value, and a panel whose options get
 * the gliding bracket highlight. "" means no filter. With `name` it also
 * submits with a form (Radix renders a hidden native select).
 */
export function DropdownSelect({
  label,
  allLabel,
  value,
  onValueChange,
  options = [],
  groups = [],
  name,
  className,
}: {
  label: string;
  /** The "no filter" option, e.g. "All levels". */
  allLabel: string;
  value: string;
  onValueChange: (value: string) => void;
  options?: DropdownOption[];
  groups?: DropdownGroup[];
  name?: string;
  className?: string;
}) {
  const item = (option: DropdownOption) => (
    <Select.Item
      key={option.value}
      value={option.value}
      className="relative flex h-8 cursor-default items-center gap-2 pr-8 pl-2.5 text-[13px] text-ink-soft outline-none select-none data-[highlighted]:text-ink data-[state=checked]:font-medium data-[state=checked]:text-ink"
    >
      <Select.ItemText>{option.label}</Select.ItemText>
      <Select.ItemIndicator className="absolute right-2.5 inline-flex">
        <Check size={12} weight="bold" aria-hidden />
      </Select.ItemIndicator>
    </Select.Item>
  );

  // Given as children, Select.Value shows the label in the server HTML too; without them Radix copies the checked
  // item's text, which exists only once the closed list has mounted in the browser.
  const selectedLabel = value
    ? ([...options, ...groups.flatMap((group) => group.options)].find((option) => option.value === value)?.label ??
      value)
    : allLabel;

  return (
    <Select.Root value={value || ALL} onValueChange={(next) => onValueChange(next === ALL ? "" : next)} name={name}>
      <Select.Trigger aria-label={label} className={filterTriggerClasses(Boolean(value), className)}>
        <span className="shrink-0 font-mono text-[11px] text-ink-muted">{label}</span>
        <span className="min-w-0 truncate font-medium">
          <Select.Value>{selectedLabel}</Select.Value>
        </span>
        <CaretDown
          size={11}
          aria-hidden
          className="shrink-0 text-ink-muted transition-transform duration-200 group-data-[state=open]:-rotate-180"
        />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={4}
          align="start"
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden border border-line bg-surface shadow-float data-[state=open]:animate-[nav-in_160ms_var(--ease-out)]"
        >
          <Select.Viewport className="p-1">
            <HoverGlide items='[role="option"]'>
              {item({ value: ALL, label: allLabel })}
              {options.map(item)}
              {groups.map((group) => (
                <Select.Group key={group.label}>
                  <Select.Label className="px-2.5 pt-2.5 pb-1 font-mono text-[10.5px] text-ink-muted">
                    {group.label}
                  </Select.Label>
                  {group.options.map(item)}
                </Select.Group>
              ))}
            </HoverGlide>
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
