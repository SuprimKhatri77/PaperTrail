"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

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
    const items = [...document.querySelectorAll<HTMLElement>("[data-feed-item]")];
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
      const items = [...document.querySelectorAll<HTMLElement>("[data-feed-item]")];
      setActive(items[currentIndex(items)]?.id ?? null);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const link = (current: boolean) =>
    cn(
      "-mx-1.5 block truncate px-1.5 py-1 text-[13px] transition-colors duration-200",
      current ? "bg-lp-panel font-medium text-ink" : "text-ink-muted hover:text-ink",
    );

  return (
    <nav aria-label="On this page">
      <HoverGlide items="a[href]" className="grid gap-4">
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
                </li>
              ))}
            </ul>
          </div>
        ))}
      </HoverGlide>
    </nav>
  );
}
