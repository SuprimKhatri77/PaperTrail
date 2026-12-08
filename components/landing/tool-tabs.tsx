"use client";

import { ArrowRight } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type ToolTab = {
  id: string;
  label: string;
  summary: string;
  href: Route;
  cta: string;
  /** The preview, rendered on the server. */
  preview: ReactNode;
};

/**
 * "All the tools" tabs: labels split by hairlines, an underline that slides
 * to the selected tab, a one-line summary and a framed preview that fades in.
 * Arrow keys move between tabs (WAI-ARIA tabs pattern).
 */
export function ToolTabs({ tabs }: { tabs: ToolTab[] }) {
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const button = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[selected];
    if (button) setBar({ left: button.offsetLeft, width: button.offsetWidth });
  }, [selected]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (selected + step + tabs.length) % tabs.length;
    setSelected(next);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  const tab = tabs[selected];
  if (!tab) return null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-lp-line px-4 pt-3 sm:px-5">
        <div
          ref={listRef}
          role="tablist"
          aria-label="Tools"
          onKeyDown={onKeyDown}
          className="relative -mb-px flex max-w-full overflow-x-auto"
        >
          {tabs.map((item, index) => (
            <button
              key={item.id}
              id={`tool-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={index === selected}
              aria-controls={`tool-panel-${item.id}`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => setSelected(index)}
              className={cn(
                "relative shrink-0 px-3 pb-3 text-[14px] whitespace-nowrap transition-colors duration-200",
                "after:absolute after:top-1 after:right-0 after:h-3.5 after:w-px after:bg-lp-line last:after:hidden",
                index === selected ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
          <span
            aria-hidden
            className="absolute bottom-0 h-0.5 bg-ink transition-[left,width] duration-300 ease-out"
            style={{ left: bar.left, width: bar.width }}
          />
        </div>
        <Link
          href={tab.href}
          className="group mb-2.5 inline-flex items-center gap-1.5 border border-lp-line bg-paper px-2.5 py-1 text-[13px] text-ink transition-colors hover:border-ink/30"
        >
          {tab.cta}
          <ArrowRight size={13} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div
        key={tab.id}
        id={`tool-panel-${tab.id}`}
        role="tabpanel"
        aria-labelledby={`tool-tab-${tab.id}`}
        className="animate-[rise_380ms_var(--ease-out)]"
      >
        <p className="px-4 py-3 text-[14px] text-ink-soft sm:px-5">{tab.summary}</p>
        <div className="lp-hatch border-t border-lp-line p-3 sm:p-5">{tab.preview}</div>
      </div>
    </div>
  );
}
