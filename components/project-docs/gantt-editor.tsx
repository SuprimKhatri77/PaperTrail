"use client";

import { ArrowDown, ArrowUp, Minus, Plus, TextIndent, TextOutdent } from "@phosphor-icons/react";
import { Popover } from "radix-ui";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { chartColor, ganttEdits, ganttPalette, ganttRows, ganttUnitNames } from "@/lib/project-docs/gantt";
import { type Gantt, type GanttColor, ganttColors, ganttUnits, maxGanttPeriods } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";
import { changedSince, useLatest } from "./undo";

/*
 * A Gantt chart's rows: each task's name and the weeks it runs, with its
 * steps indented under it. A task with steps takes its weeks from them. The
 * strip on each row is the bar as it will print.
 */

const rowAction =
  "grid size-6 place-items-center text-ink-muted opacity-0 transition-opacity hover:text-ink focus-visible:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100 disabled:invisible";

function Action({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(rowAction, danger && "hover:text-danger")}
      >
        {children}
      </button>
    </Tip>
  );
}

/** The colours as squares to pick from; `value` null when tasks differ (none is marked). */
function Swatches({
  value,
  label,
  onPick,
}: {
  value: GanttColor | null;
  label: (name: string) => string;
  onPick: (color: GanttColor) => void;
}) {
  return (
    <div className="flex gap-1">
      {ganttColors.map((color) => (
        <Tip key={color} label={label(ganttPalette[color].name)}>
          <button
            type="button"
            aria-label={label(ganttPalette[color].name)}
            aria-pressed={value === color}
            onClick={() => onPick(color)}
            className={cn(
              "size-5 border border-black/10 outline-offset-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-ink",
              value === color && "outline-2 outline-ink",
            )}
            style={{ background: `#${ganttPalette[color].task}` }}
          />
        </Tip>
      ))}
    </div>
  );
}

/** A task's colour: its square, opening the colours to pick from. */
function TaskColor({ name, value, onPick }: { name: string; value: GanttColor; onPick: (color: GanttColor) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tip label={`Bar colour: ${ganttPalette[value].name}`}>
        <Popover.Trigger
          aria-label={`Colour of ${name}: ${ganttPalette[value].name}`}
          className="grid size-6 place-items-center"
        >
          <span className="size-3 border border-black/10" style={{ background: `#${ganttPalette[value].task}` }} />
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={12}
          className="z-50 border border-line bg-surface p-2 shadow-float"
        >
          <Swatches
            value={value}
            label={(color) => `${color} for ${name}`}
            onPick={(color) => {
              onPick(color);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PeriodSelect({
  label,
  value,
  periods,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  periods: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <select
      aria-label={label}
      title={disabled ? "From its steps" : undefined}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      className="tabular h-8 w-full cursor-pointer bg-transparent px-1 font-mono text-xs outline-none focus:bg-sunken/70 disabled:cursor-default disabled:text-ink-muted"
    >
      {Array.from({ length: periods }, (_, index) => (
        <option key={index} value={index + 1}>
          {index + 1}
        </option>
      ))}
    </select>
  );
}

export function GanttEditor({ gantt, onChange }: { gantt: Gantt; onChange: (gantt: Gantt) => void }) {
  const latest = useLatest(gantt);
  const rows = ganttRows(gantt);
  const unit = ganttUnitNames[gantt.unit];

  /** Removing rows with names in them can be undone (until the chart changes again). */
  function remove(id: string) {
    const gone = ganttEdits.removed(gantt, id);
    const next = ganttEdits.remove(gantt, id);
    onChange(next);
    if (!gone.some((task) => task.name.trim())) return;
    const name = gone[0].name.trim() || (gone[0].step ? "Step" : "Task");
    toast(gone.length > 1 ? `${name} and its steps removed` : `${name} removed`, {
      action: {
        label: "Undo",
        onClick: () => (JSON.stringify(latest.current) === JSON.stringify(next) ? onChange(gantt) : changedSince()),
      },
    });
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-5 text-xs text-ink-muted">
        <label className="grid gap-0.5">
          <span>Columns</span>
          <select
            value={gantt.periods}
            onChange={(event) => onChange(ganttEdits.setPeriods(gantt, Number(event.target.value)))}
            className="tabular h-7 w-16 cursor-pointer border-b border-line-strong bg-transparent font-mono text-sm text-ink outline-none focus:border-ink"
          >
            {Array.from({ length: maxGanttPeriods }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-0.5">
          <span>Counted in</span>
          <select
            value={gantt.unit}
            onChange={(event) => onChange({ ...gantt, unit: event.target.value as Gantt["unit"] })}
            className="h-7 cursor-pointer border-b border-line-strong bg-transparent text-sm text-ink outline-none focus:border-ink"
          >
            {ganttUnits.map((value) => (
              <option key={value} value={value}>
                {ganttUnitNames[value].plural}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-1">
          <span>Colour (all tasks)</span>
          <Swatches
            value={chartColor(gantt)}
            label={(color) => `All bars ${color.toLowerCase()}`}
            onPick={(color) => onChange(ganttEdits.setAllColors(gantt, color))}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-left font-mono text-[11px] text-ink-muted">
              <th className="px-2 py-1 font-normal">Task</th>
              <th className="w-14 px-1 font-normal">From</th>
              <th className="w-14 px-1 font-normal">To</th>
              <th className="min-w-32 px-2 font-normal">{unit.plural}</th>
              <th className="w-px" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const name = row.task.name.trim() || `${row.step ? "step" : "task"} ${index + 1}`;
              return (
                <tr key={row.task.id} className="group/row border-t border-line">
                  <td className="p-0">
                    <input
                      aria-label={`${row.step ? "Step" : "Task"} ${index + 1}`}
                      value={row.task.name}
                      placeholder={row.step ? "A step of the task above" : "Task"}
                      onChange={(event) =>
                        onChange(ganttEdits.setTask(gantt, row.task.id, { name: event.target.value }))
                      }
                      className={cn(
                        "h-8 w-full min-w-40 bg-transparent px-2 outline-none placeholder:text-ink-muted/70 focus:bg-sunken/70",
                        row.step ? "pl-7" : "font-semibold",
                      )}
                    />
                  </td>
                  <td className="p-0">
                    <PeriodSelect
                      label={`From ${unit.one.toLowerCase()} (${name})`}
                      value={row.start}
                      periods={gantt.periods}
                      disabled={row.spansSteps}
                      onChange={(start) => onChange(ganttEdits.setTask(gantt, row.task.id, { start }))}
                    />
                  </td>
                  <td className="p-0">
                    <PeriodSelect
                      label={`To ${unit.one.toLowerCase()} (${name})`}
                      value={row.end}
                      periods={gantt.periods}
                      disabled={row.spansSteps}
                      onChange={(end) => onChange(ganttEdits.setTask(gantt, row.task.id, { end }))}
                    />
                  </td>
                  <td className="px-2">
                    <div
                      aria-hidden
                      className="grid h-3 gap-px"
                      style={{ gridTemplateColumns: `repeat(${gantt.periods}, minmax(0, 1fr))` }}
                    >
                      {Array.from({ length: gantt.periods }, (_, period) => (
                        <span
                          key={period}
                          className="bg-sunken"
                          style={
                            period + 1 >= row.start && period + 1 <= row.end
                              ? { background: `#${row.fill}` }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  </td>
                  <td className="pl-1">
                    <div className="flex">
                      {row.step ? (
                        <span className="size-6" />
                      ) : (
                        <TaskColor
                          name={name}
                          value={row.color}
                          onPick={(color) => onChange(ganttEdits.setColor(gantt, row.task.id, color))}
                        />
                      )}
                      {row.step ? (
                        <Action
                          label={`Make ${name} a task of its own`}
                          onClick={() => onChange(ganttEdits.setStep(gantt, row.task.id, false))}
                        >
                          <TextOutdent size={13} aria-hidden />
                        </Action>
                      ) : (
                        <>
                          <Action
                            label={`Add a step to ${name}`}
                            onClick={() => onChange(ganttEdits.addStep(gantt, row.task.id))}
                          >
                            <Plus size={12} aria-hidden />
                          </Action>
                          <Action
                            label={`Make ${name} a step of the task above`}
                            disabled={index === 0}
                            onClick={() => onChange(ganttEdits.setStep(gantt, row.task.id, true))}
                          >
                            <TextIndent size={13} aria-hidden />
                          </Action>
                        </>
                      )}
                      <Action
                        label={`Move ${name} up`}
                        disabled={index === 0}
                        onClick={() => onChange(ganttEdits.move(gantt, row.task.id, -1))}
                      >
                        <ArrowUp size={12} aria-hidden />
                      </Action>
                      <Action
                        label={`Move ${name} down`}
                        disabled={index === rows.length - 1}
                        onClick={() => onChange(ganttEdits.move(gantt, row.task.id, 1))}
                      >
                        <ArrowDown size={12} aria-hidden />
                      </Action>
                      <Action label={`Remove ${name}`} danger onClick={() => remove(row.task.id)}>
                        <Minus size={12} aria-hidden />
                      </Action>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => onChange(ganttEdits.addTask(gantt))}>
          <Plus size={12} aria-hidden /> Task
        </Button>
        <span className="ml-auto text-[11px] text-ink-muted">
          A task with steps runs from its first step to its last. + on a task adds a step.
        </span>
      </div>
    </div>
  );
}
