"use client";

import { ArrowRight, CaretDown } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type BarItem = {
  href: string;
  label: string;
  /** Small mono text on the right: a count. */
  meta?: string;
  /** The place the page is in. */
  current?: boolean;
  /** A place with nothing in it yet. */
  dim?: boolean;
};
export type BarMenu = {
  groups: { label: string; items: BarItem[] }[];
  /** Links to the full lists, under the groups. */
  more?: { href: string; label: string }[];
};
/**
 * One step of the bar: a place (its link, then a caret that opens its
 * siblings), or with no `href` the next step down, a menu of the place's
 * children named by what they are ("Semester").
 */
export type BarSegment = {
  label: string;
  /** A shorter label for phones ("KU"). */
  short?: string;
  href?: string;
  /** The page is this place (not a paper inside it). */
  current?: boolean;
  /** The caret's name: "Switch university", or the next step's "Choose a semester". */
  menuLabel: string;
  menu: BarMenu;
};

// Fades on the edges the bar can scroll towards.
const fades = {
  none: "",
  start: "[mask-image:linear-gradient(to_right,transparent,black_1.5rem)]",
  end: "[mask-image:linear-gradient(to_left,transparent,black_1.5rem)]",
  both: "[mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]",
};

/**
 * The catalog bar (components/shell/catalog-bar.tsx): University / Program /
 * Semester / Subject, each with a menu of the others at its level. When it
 * doesn't fit (a phone), it scrolls sideways, starts scrolled to the deepest
 * step, and fades on the side there's more.
 */
export function CatalogBarView({ segments, className }: { segments: BarSegment[]; className?: string }) {
  const list = useRef<HTMLOListElement>(null);
  const [fade, setFade] = useState<keyof typeof fades>("none");
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => {
      const start = element.scrollLeft > 1;
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setFade(start && end ? "both" : start ? "start" : end ? "end" : "none");
    };
    element.scrollLeft = element.scrollWidth;
    update();
    const resized = new ResizeObserver(update);
    resized.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      resized.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [segments]);

  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol
        ref={list}
        className={cn(
          "flex min-w-0 items-center overflow-x-auto text-[13px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          fades[fade],
        )}
      >
        {segments.map((segment, index) => (
          <li key={segment.href ?? segment.label} className="flex shrink-0 items-center">
            {index > 0 ? (
              <span aria-hidden className="px-1 text-line-strong">
                /
              </span>
            ) : null}
            <Segment segment={segment} />
          </li>
        ))}
      </ol>
    </nav>
  );
}

const focusInside = "focus-visible:-outline-offset-2";

function Segment({ segment }: { segment: BarSegment }) {
  const { label, short, href, current, menuLabel, menu } = segment;
  // The menu opens under the step's name, not only its caret.
  const link = useRef<HTMLAnchorElement>(null);
  const [alignOffset, setAlignOffset] = useState(0);
  return (
    <DropdownMenu.Root onOpenChange={(open) => open && setAlignOffset(-(link.current?.offsetWidth ?? 0))}>
      {href ? (
        <Link
          ref={link}
          href={href as Route}
          aria-current={current ? "page" : undefined}
          title={label}
          className={cn(
            "flex h-7 min-w-0 items-center pr-0.5 pl-1.5 transition-colors hover:text-ink",
            current ? "font-medium text-ink" : "text-ink-soft",
            focusInside,
          )}
        >
          {short ? (
            <>
              <span className="sm:hidden">{short}</span>
              <span className="max-w-72 truncate max-sm:hidden">{label}</span>
            </>
          ) : (
            <span className="max-w-44 truncate sm:max-w-72">{label}</span>
          )}
        </Link>
      ) : null}
      <DropdownMenu.Trigger
        aria-label={menuLabel}
        title={menuLabel}
        className={cn(
          "group inline-flex h-7 shrink-0 items-center gap-1 text-ink-muted transition-colors hover:bg-sunken hover:text-ink",
          "data-[state=open]:bg-sunken data-[state=open]:text-ink",
          href ? "w-5 justify-center" : "px-1.5",
          focusInside,
        )}
      >
        {href ? null : <span>{label}</span>}
        <CaretDown
          size={11}
          aria-hidden
          className="transition-transform duration-200 ease-out group-data-[state=open]:-rotate-180"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          alignOffset={alignOffset}
          sideOffset={8}
          collisionPadding={8}
          className={cn(
            "z-50 max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))] w-max max-w-[min(24rem,calc(100vw-1rem))] min-w-56",
            "origin-(--radix-dropdown-menu-content-transform-origin) overflow-y-auto border border-lp-line bg-lp-panel p-1 shadow-float",
            "data-[state=closed]:animate-[nav-out_120ms_ease-in] data-[state=open]:animate-[nav-in_180ms_var(--ease-out)]",
          )}
        >
          {menu.groups.map((group, index) => (
            <DropdownMenu.Group key={group.label}>
              {index > 0 ? <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-lp-line" /> : null}
              <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 font-mono text-[11px] text-ink-muted">
                {group.label}
              </DropdownMenu.Label>
              {group.items.map((item) => (
                <DropdownMenu.Item key={item.href} asChild>
                  <Link
                    href={item.href as Route}
                    aria-current={item.current ? "page" : undefined}
                    className={cn(
                      "relative flex items-baseline justify-between gap-6 py-1.5 pr-2 pl-2.5 outline-none select-none",
                      "text-[13px] transition-colors duration-100 data-[highlighted]:bg-sunken data-[highlighted]:text-ink",
                      // The place the page is in: the sidebar's ink bar.
                      item.current
                        ? "font-medium text-ink before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:bg-ink"
                        : "text-ink-soft",
                    )}
                  >
                    <span className={cn("truncate", item.dim && "opacity-60")}>{item.label}</span>
                    {item.meta ? (
                      <span className="tabular shrink-0 font-mono text-[11px] font-normal text-ink-muted">
                        {item.meta}
                      </span>
                    ) : null}
                  </Link>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Group>
          ))}
          {menu.more?.length ? (
            <>
              <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-lp-line" />
              {menu.more.map((link) => (
                <DropdownMenu.Item key={link.href} asChild>
                  <Link
                    href={link.href as Route}
                    className="group flex items-center justify-between gap-6 px-2.5 py-1.5 font-mono text-[11px] text-ink-muted outline-none select-none data-[highlighted]:bg-sunken data-[highlighted]:text-ink"
                  >
                    {link.label}
                    <ArrowRight
                      size={11}
                      aria-hidden
                      className="transition-transform duration-200 group-data-[highlighted]:translate-x-0.5"
                    />
                  </Link>
                </DropdownMenu.Item>
              ))}
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
