import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Bone } from "@/components/ui/skeletons";
import { cn } from "@/lib/utils";

/*
 * Dashboard pieces after Langfuse's home: cards with a title row, bar lists
 * (rows with a proportional bar behind the label) and small column charts.
 * Plain HTML and CSS, so they render on the server with no chart library.
 */

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

/** 1234 → "1.2K"; small numbers as they are. */
export function formatCompact(value: number) {
  return value < 1000 ? full.format(value) : compact.format(value);
}

export function DashCard({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-lg border border-line bg-surface-raised", className)}>
      <header className="flex items-start justify-between gap-4 px-4 pt-3.5 pb-2">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0 text-xs">{action}</div> : null}
      </header>
      <div className="flex flex-1 flex-col px-4 pb-4">{children}</div>
    </section>
  );
}

/** "View all" style link in a card's title row. */
export function CardLink({ href, children }: { href: Route; children: ReactNode }) {
  return (
    <Link href={href} className="text-xs text-ink-muted transition-colors hover:text-ink">
      {children}
    </Link>
  );
}

/** A metric card: label, big number, and a line under it (a trend or a split). */
export function MetricCard({ label, value, hint }: { label: string; value: number; hint?: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface-raised px-4 py-3.5">
      <h2 className="text-xs font-medium text-ink-muted">{label}</h2>
      <p
        className="tabular mt-1.5 text-2xl leading-none font-semibold tracking-tight text-ink"
        title={full.format(value)}
      >
        {formatCompact(value)}
      </p>
      {hint ? <p className="mt-2 truncate text-xs text-ink-muted">{hint}</p> : null}
    </section>
  );
}

/** A metric card whose number loads; the label is known. */
export function MetricCardSkeleton({ label }: { label: string }) {
  return (
    <section aria-hidden className="rounded-lg border border-line bg-surface-raised px-4 py-3.5">
      <h2 className="text-xs font-medium text-ink-muted">{label}</h2>
      <p className="mt-1.5 flex h-6 items-center">
        <Bone className="h-5 w-16" />
      </p>
      <p className="mt-2 flex h-[1lh] items-center text-xs">
        <Bone className="h-2.5 w-32" />
      </p>
    </section>
  );
}

export type BarItem = { key: string; label: ReactNode; detail?: ReactNode; href?: Route; value: number };

/** Ranked rows, each with a bar sized against the largest value. */
export function BarList({
  items,
  unit,
  empty = "Nothing yet",
}: {
  items: BarItem[];
  /** Column header for the values, e.g. "Views". */
  unit: string;
  empty?: string;
}) {
  if (items.length === 0) return <p className="py-6 text-center text-xs text-ink-muted">{empty}</p>;
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="min-w-0">
      <div className="flex justify-between pb-1.5 text-[11px] font-medium text-ink-muted">
        <span>Name</span>
        <span>{unit}</span>
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {items.map((item, index) => (
          <li key={item.key} className="flex items-center gap-3">
            <div className="relative h-7 min-w-0 flex-1 overflow-hidden">
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 origin-left animate-[grow-x_800ms_var(--ease-out)_both] rounded-sm bg-chart-bar"
                style={{ width: `${Math.max(2, (item.value / max) * 100)}%`, animationDelay: `${index * 50}ms` }}
              />
              <span className="relative flex h-full min-w-0 items-center gap-1.5 px-2 text-xs">
                {item.href ? (
                  <Link href={item.href} className="min-w-0 shrink-0 truncate text-ink hover:underline max-w-full">
                    {item.label}
                  </Link>
                ) : (
                  <span className="min-w-0 max-w-full shrink-0 truncate text-ink">{item.label}</span>
                )}
                {item.detail ? (
                  <span className="hidden min-w-0 flex-1 truncate text-ink-muted sm:inline">{item.detail}</span>
                ) : null}
              </span>
            </div>
            <span
              className="tabular w-12 shrink-0 text-right font-mono text-xs text-ink-soft"
              title={full.format(item.value)}
            >
              {formatCompact(item.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type ColumnSeries = { key: string; label: string; className: string };
export type ColumnDatum = { key: string; label: string; /** Shown in the tooltip. */ title: string; values: number[] };

/** Round up to 1, 2 or 5 × 10^n so the axis reads well. */
function niceMax(value: number) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= value) ?? 10;
  return step * power;
}

/** Stacked columns (one per datum) with a light grid, legend and hover tooltips. */
export function ColumnChart({
  data,
  series,
  caption,
  height = 176,
}: {
  data: ColumnDatum[];
  series: ColumnSeries[];
  /** Describes the chart for screen readers (a table with the numbers follows). */
  caption: string;
  height?: number;
}) {
  const max = niceMax(Math.max(0, ...data.map((datum) => datum.values.reduce((sum, value) => sum + value, 0))));
  const ticks = [max, max / 2, 0];
  return (
    <figure className="flex flex-1 flex-col">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1" aria-hidden>
        {series.map((entry) => (
          <span key={entry.key} className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <span className={cn("size-2 rounded-[2px]", entry.className)} />
            {entry.label}
          </span>
        ))}
      </div>

      <div className="flex gap-2" aria-hidden>
        <div
          className="flex flex-col justify-between text-right font-mono text-[10px] text-ink-muted"
          style={{ height }}
        >
          {ticks.map((tick) => (
            <span key={tick} className="-my-1.5 leading-3">
              {formatCompact(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {ticks.map((tick) => (
              <span
                key={tick}
                className={cn("block border-t", tick === 0 ? "border-line-strong" : "border-dashed border-line")}
              />
            ))}
          </div>
          <div className="relative flex items-end gap-[3px] sm:gap-1.5" style={{ height }}>
            {data.map((datum, index) => {
              const total = datum.values.reduce((sum, value) => sum + value, 0);
              return (
                <div key={datum.key} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div
                    className="flex w-full origin-bottom animate-[grow-y_700ms_var(--ease-out)_both] flex-col-reverse overflow-hidden rounded-t-[3px] transition-opacity group-hover:opacity-80"
                    style={{ height: `${(total / max) * 100}%`, animationDelay: `${index * 35}ms` }}
                  >
                    {datum.values.map((value, index) =>
                      value > 0 ? (
                        <span
                          key={series[index]?.key ?? index}
                          className={cn("block w-full", series[index]?.className)}
                          style={{ height: `${(value / total) * 100}%` }}
                        />
                      ) : null,
                    )}
                  </div>
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 rounded-md border border-line bg-paper px-2.5 py-1.5 text-xs whitespace-nowrap shadow-float group-hover:block">
                    <p className="font-medium text-ink">{datum.title}</p>
                    {series.map((entry, index) => (
                      <p key={entry.key} className="mt-0.5 flex items-center gap-1.5 text-ink-muted">
                        <span className={cn("size-2 rounded-[2px]", entry.className)} />
                        {entry.label}
                        <span className="tabular ml-auto pl-3 font-mono text-ink">{datum.values[index] ?? 0}</span>
                      </p>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-[3px] sm:gap-1.5">
            {data.map((datum, index) => (
              <span
                key={datum.key}
                className={cn(
                  "min-w-0 flex-1 truncate text-center font-mono text-[10px] text-ink-muted",
                  // On narrow screens label every other column.
                  index % 2 === 1 && "max-sm:invisible",
                )}
              >
                {datum.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((entry) => (
              <th key={entry.key} scope="col">
                {entry.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((datum) => (
            <tr key={datum.key}>
              <th scope="row">{datum.title}</th>
              {datum.values.map((value, index) => (
                <td key={series[index]?.key ?? index}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** A BarList while it loads: its header, then grey bars of falling length. */
export function BarListSkeleton({ unit, rows = 6 }: { unit: string; rows?: number }) {
  return (
    <div aria-hidden className="min-w-0">
      <div className="flex justify-between pb-1.5 text-[11px] font-medium text-ink-muted">
        <span>Name</span>
        <span>{unit}</span>
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {Array.from({ length: rows }, (_, row) => (
          <li key={row} className="flex items-center gap-3">
            <span className="h-7 min-w-0 flex-1">
              <span className="skeleton block h-full rounded-sm" style={{ width: `${90 - row * 14}%` }} />
            </span>
            <span className="flex w-12 shrink-0 justify-end">
              <Bone className="h-2.5 w-8" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A ColumnChart while it loads: the legend and an empty grid of the same height. */
export function ColumnChartSkeleton({
  series,
  height = 176,
}: {
  series: Omit<ColumnSeries, "key">[];
  height?: number;
}) {
  return (
    <div aria-hidden className="flex flex-1 flex-col">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
        {series.map((entry) => (
          <span key={entry.label} className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <span className={cn("size-2 rounded-[2px]", entry.className)} />
            {entry.label}
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <span className="w-5 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col justify-between" style={{ height }}>
          <span className="block border-t border-dashed border-line" />
          <span className="block border-t border-dashed border-line" />
          <span className="block border-t border-line-strong" />
        </div>
      </div>
      {/* The month or year labels under the columns. */}
      <div className="mt-1.5 font-mono text-[10px]">&nbsp;</div>
    </div>
  );
}
