"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Box = { x: number; y: number; width: number; height: number };

/**
 * The "you are here" marker of a list: a panel fill with an ink bar on its
 * left edge that slides to whichever link is current (`aria-current`), instead
 * of each link drawing its own. Place it as a direct child of the list's
 * positioned container; it sits behind the links. It follows navigation,
 * scroll spies flipping aria-current, and rows opening or closing above it.
 */
export function ActiveMarker({ selector = "[aria-current]" }: { selector?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  // No slide for the first placement (it would fly in from the top).
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const container = ref.current?.parentElement;
    if (!container) return;
    const measure = () => {
      const current = container.querySelector<HTMLElement>(selector);
      if (!current || current.offsetParent === null) {
        setBox(null);
        return;
      }
      const outer = container.getBoundingClientRect();
      const rect = current.getBoundingClientRect();
      setBox({ x: rect.left - outer.left, y: rect.top - outer.top, width: rect.width, height: rect.height });
    };
    const frame = requestAnimationFrame(() => {
      measure();
      requestAnimationFrame(() => setAnimate(true));
    });
    const mutations = new MutationObserver(measure);
    mutations.observe(container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-current"],
    });
    const resizes = new ResizeObserver(measure);
    resizes.observe(container);
    // Rows that open with an entrance animation settle after it ends.
    container.addEventListener("animationend", measure);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resizes.disconnect();
      container.removeEventListener("animationend", measure);
    };
  }, [selector]);

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 left-0 -z-10 bg-lp-panel shadow-[inset_2px_0_0_var(--color-ink)]",
        animate &&
          "motion-safe:transition-[transform,width,height,opacity] motion-safe:duration-300 motion-safe:ease-out",
        box ? "opacity-100" : "opacity-0",
      )}
      style={
        box
          ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.width, height: box.height }
          : { width: 0, height: 0 }
      }
    />
  );
}
