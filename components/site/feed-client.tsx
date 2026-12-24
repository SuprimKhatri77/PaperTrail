"use client";

import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { ActiveMarker } from "@/components/ui/active-marker";
import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";
import { sendCounterBeacon } from "./view-beacon";

/*
 * Client parts of the subject feed (components/site/subject-feed.tsx): view
 * counting for papers read inline, j/k stepping, and the "On this page" tree.
 */

const SEEN_AFTER_MS = 1500;

/** Counts a view once the paper has stayed at least a third on screen for a moment. */
export function SeenBeacon({ resourceId, children }: { resourceId: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry?.isIntersecting) return;
        timer = setTimeout(() => {
          sendCounterBeacon(resourceId, "view");
          observer.disconnect();
        }, SEEN_AFTER_MS);
      },
      { threshold: 0.33 },
    );
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [resourceId]);
  return <div ref={ref}>{children}</div>;
}

/** Feed items in the open tab (the other tab's panel is hidden). */
function visibleItems() {
  return [...document.querySelectorAll<HTMLElement>("[data-feed-item]")].filter((item) => item.offsetParent !== null);
}

/** The feed item whose top has passed the upper third of the screen. */
function currentIndex(items: HTMLElement[]) {
  const line = window.innerHeight / 3;
  let index = -1;
  items.forEach((item, i) => {
    if (item.getBoundingClientRect().top <= line) index = i;
  });
  return index;
}

/** j / k move to the next or previous paper in the feed. Renders nothing. */
export function FeedKeys() {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key !== "j" && event.key !== "k") return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
    const items = visibleItems();
    if (items.length === 0) return;
    event.preventDefault();
    const index = currentIndex(items);
    const next = items[event.key === "j" ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0)];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    next?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);
  return null;
}

export type FeedIndexGroup = {
  id: string;
  label: string;
  /** Years of papers, units of notes. */
  groups: { id: string; label: string; items: { id: string; label: string }[] }[];
};

/** "On this page" as a tree: section → year (or unit) → paper, the one in view marked. */
export function FeedIndex({ sections }: { sections: FeedIndexGroup[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    function update() {
      const items = visibleItems();
      setActive(items[currentIndex(items)]?.id ?? null);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener(TAB_EVENT, update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener(TAB_EVENT, update);
    };
  }, []);

  const link = (current: boolean) =>
    cn(
      "-mx-1.5 block truncate px-1.5 py-1 text-[13px] transition-colors duration-200",
      current ? "font-medium text-ink" : "text-ink-muted hover:text-ink",
    );

  return (
    <nav aria-label="On this page">
      <HoverGlide items="a[href]" className="grid gap-4">
        <ActiveMarker />
        {sections.map((section) => (
          <div key={section.id}>
            <a href={`#${section.id}`} className="font-mono text-[11px] text-ink-muted hover:text-ink">
              {section.label.toLowerCase()}
            </a>
            <ul className="lp-tree mt-1.5 [--tree-mid:0.875rem]">
              {section.groups.map((group) => (
                <li key={group.id}>
                  <a href={`#${group.id}`} className={link(false)}>
                    {group.label}
                  </a>
                  {group.items.length ? (
                    <ul className="lp-tree [--tree-mid:0.875rem]">
                      {group.items.map((item) => (
                        <li key={item.id}>
                          <a
                            href={`#${item.id}`}
                            aria-current={active === item.id ? "location" : undefined}
                            className={link(active === item.id)}
                          >
                            {item.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </HoverGlide>
    </nav>
  );
}

/** Fired on window when the feed switches tab, so the index re-reads what is visible. */
const TAB_EVENT = "feed-tab-change";

export type FeedTab = {
  id: string;
  label: string;
  /** A shorter label for phones, where four tabs don't fit ("Papers"). */
  shortLabel?: string;
  count: number;
  panel: ReactNode;
};

/**
 * Question papers | Notes | Syllabus (| Questions) as tabs (papers first), with an
 * underline that slides to the selected one. Every panel is server-rendered;
 * the others are hidden, so their PDFs don't load until opened. The tab lives in the URL
 * hash (#notes), and a link to an item in the hidden tab (the rail index)
 * switches to it and scrolls there.
 */
export function FeedTabs({
  tabs,
  defaultIndex = 0,
  aside,
}: {
  tabs: FeedTab[];
  defaultIndex?: number;
  /** Small text on the right of the tab bar. */
  aside?: ReactNode;
}) {
  const [selected, setSelected] = useState(defaultIndex);
  const listRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const button = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[selected];
      if (button) setBar({ left: button.offsetLeft, width: button.offsetWidth });
    };
    measure();
    window.dispatchEvent(new Event(TAB_EVENT));
    // A phone turned sideways switches the tabs between short and long labels: follow it.
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [selected]);

  // Follow the hash: #notes, or #r-<slug> of an item in either tab.
  const followHash = useEffectEvent(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const index = tabs.findIndex(
      (tab) =>
        tab.id === id || document.getElementById(`feed-panel-${tab.id}`)?.querySelector(`[id="${CSS.escape(id)}"]`),
    );
    if (index < 0) return;
    setSelected(index);
    // Scroll once the panel is shown (an item id, not the tab itself).
    if (id !== tabs[index]?.id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  });
  useEffect(() => {
    // The hash the page opened with, read after the first paint.
    const frame = requestAnimationFrame(() => followHash());
    const listener = () => followHash();
    window.addEventListener("hashchange", listener);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", listener);
    };
  }, []);

  function choose(index: number) {
    setSelected(index);
    const tab = tabs[index];
    if (!tab) return;
    // Keep the tab in the URL without jumping: the first tab is the default.
    const url = new URL(window.location.href);
    url.hash = index === defaultIndex ? "" : tab.id;
    window.history.replaceState(window.history.state, "", url);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (selected + step + tabs.length) % tabs.length;
    choose(next);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line px-4 pt-2 sm:px-6">
        <div
          ref={listRef}
          role="tablist"
          aria-label="Papers and notes"
          onKeyDown={onKeyDown}
          className="relative -mb-px flex"
        >
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              id={`feed-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={index === selected}
              aria-controls={`feed-panel-${tab.id}`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => choose(index)}
              className={cn(
                "flex h-11 items-center gap-2 px-2.5 text-[14px] whitespace-nowrap transition-colors duration-200 first:pl-0 sm:px-3",
                index === selected ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {tab.shortLabel ? (
                <>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </>
              ) : (
                tab.label
              )}
              <span className="tabular font-mono text-[11px] text-ink-muted">{tab.count}</span>
            </button>
          ))}
          <span
            aria-hidden
            className="absolute bottom-0 h-0.5 bg-ink transition-[left,width] duration-300 ease-out"
            style={{ left: bar.left, width: bar.width }}
          />
        </div>
        {aside ? <div className="pb-3 text-xs text-ink-muted">{aside}</div> : null}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          id={`feed-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`feed-tab-${tab.id}`}
          hidden={index !== selected}
          className="animate-[rise_320ms_var(--ease-out)]"
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
