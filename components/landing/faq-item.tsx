"use client";

import { Plus } from "@phosphor-icons/react";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const duration = 280;
// The site's --ease-out.
const easing = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * One FAQ question: a native <details>, so the answers are in the page for search engines and it opens without
 * JavaScript, with its height animated by script. CSS alone (interpolate-size on ::details-content) only animates
 * in Chromium: Safari, so every iPhone, snapped open and shut. A click mid-animation turns it around from where it is.
 */
export function FaqItem({
  question,
  defaultOpen = false,
  className,
  children,
}: {
  question: string;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const running = useRef<Animation | null>(null);
  // Drives the icon, so it turns when the answer starts closing, not when it has closed.
  const [open, setOpen] = useState(defaultOpen);

  function toggle(event: MouseEvent) {
    const element = details.current;
    const content = body.current;
    if (!element || !content || !content.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();

    const closing = running.current ? open : element.open;
    // A closed answer measures at its full height in Chromium (its content is only hidden), so it starts from 0.
    const from = running.current || element.open ? content.getBoundingClientRect().height : 0;
    running.current?.cancel();
    if (!closing) element.open = true;
    setOpen(!closing);

    const animation = content.animate(
      [
        { height: `${from}px`, opacity: closing ? 1 : 0 },
        { height: `${closing ? 0 : content.scrollHeight}px`, opacity: closing ? 0 : 1 },
      ],
      { duration, easing },
    );
    running.current = animation;
    animation.onfinish = () => {
      running.current = null;
      if (closing) element.open = false;
    };
  }

  return (
    <details
      ref={details}
      open={defaultOpen}
      // A native toggle (reduced motion, find-in-page opening it) keeps the icon in step.
      onToggle={() => {
        if (!running.current && details.current) setOpen(details.current.open);
      }}
      className={className}
    >
      <summary
        onClick={toggle}
        className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] text-ink [&::-webkit-details-marker]:hidden"
      >
        {question}
        <Plus
          size={14}
          aria-hidden
          className={cn("shrink-0 text-ink-muted transition-transform duration-300 ease-out", open && "rotate-45")}
        />
      </summary>
      <div ref={body} className="overflow-hidden">
        <div className="pb-5 text-[15px] leading-relaxed text-ink-soft">{children}</div>
      </div>
    </details>
  );
}
