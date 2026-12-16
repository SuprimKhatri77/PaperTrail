import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * The landing page's building blocks, after langfuse.com: square frames with
 * crop marks at the corners, a highlighter stroke behind key words, and
 * small monospace labels.
 */

/** Crop marks: short ticks crossing each corner of the parent (which must be `relative`). */
export function Corners() {
  const tick = "pointer-events-none absolute size-2.5 border-ink/70";
  return (
    <span aria-hidden>
      <span className={cn(tick, "-top-[5px] -left-[5px] border-t border-l")} />
      <span className={cn(tick, "-top-[5px] -right-[5px] border-t border-r")} />
      <span className={cn(tick, "-bottom-[5px] -left-[5px] border-b border-l")} />
      <span className={cn(tick, "-right-[5px] -bottom-[5px] border-r border-b")} />
    </span>
  );
}

/** A hairline box with crop marks. */
export function Frame({
  className,
  children,
  as: Tag = "div",
}: {
  className?: string;
  children: ReactNode;
  as?: "div" | "section" | "footer";
}) {
  return (
    <Tag className={cn("relative border border-lp-line bg-lp-panel", className)}>
      <Corners />
      {children}
    </Tag>
  );
}

/** Words behind a highlighter stroke. */
export function Mark({ children, sweep = false }: { children: ReactNode; sweep?: boolean }) {
  return <span className={cn("lp-mark", sweep && "lp-mark-sweep")}>{children}</span>;
}

/** Small monospace label ("observe", "Learn more →"). */
export function Mono({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("font-mono text-[11px] tracking-tight text-ink-muted", className)}>{children}</span>;
}

/** Section heading with an optional lede, revealed as it scrolls into view. */
export function SectionHead({
  id,
  title,
  lede,
  className,
}: {
  /** The section id: the heading becomes `${id}-title`, which labels the section. */
  id: string;
  title: ReactNode;
  lede?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("lp-reveal max-w-2xl", className)}>
      <h2
        id={`${id}-title`}
        className="text-[2rem] leading-[1.15] font-medium tracking-[-0.02em] text-ink sm:text-[2.5rem]"
      >
        {title}
      </h2>
      {lede ? <p className="mt-4 text-base leading-relaxed text-ink-soft sm:text-[1.0625rem]">{lede}</p> : null}
    </div>
  );
}

/** A landing section: anchor target with room around it. */
export function Section({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("scroll-mt-24 py-20 sm:py-24", className)}>
      {children}
    </section>
  );
}
