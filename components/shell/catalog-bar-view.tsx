"use client";

import { ArrowRight, CaretDown } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

import { HoverGlide } from "@/components/ui/hover-glide";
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

/**
 * The open menu: which step's, whether the pointer opened it (it closes when the pointer leaves) or a press, and on
 * which page (a link in a menu, or the bar, going somewhere closes it).
 */
type Open = { step: number; by: "hover" | "press"; path: string };
// Hover intent: how long the pointer rests on a step before its menu opens, and how long a hover-opened menu stays
// after the pointer leaves the step and the menu (time to cross the gap between them).
const openDelay = 80;
const closeDelay = 160;

/** The bar's menus open on hover with a mouse, one at a time, as the site's top nav does; presses and keys as before. */
function useHoverMenus() {
  const pathname = usePathname();
  const [state, setState] = useState<Open | null>(null);
  const latest = useRef<Open | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The hover closed a menu (or moved to another): its focus doesn't go back to its caret, as after Escape.
  const quiet = useRef(false);
  // A step whose name was just pressed (to go to its page): no hover-open there until the pointer leaves it.
  const held = useRef<number | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** The open menu, if it was opened on this page. */
  const current = () => (latest.current?.path === pathname ? latest.current : null);
  const setOpen = (next: Omit<Open, "path"> | null) => {
    latest.current = next && { ...next, path: pathname };
    setState(latest.current);
  };
  const later = (run: () => void, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(run, delay);
  };

  return {
    open: state?.path === pathname ? state : null,
    /** The pointer came onto a step. */
    enter(step: number, event: PointerEvent) {
      if (event.pointerType !== "mouse" || held.current === step) return;
      const opened = current();
      if (opened?.step === step) return clearTimeout(timer.current);
      // Another menu is open: switch at once, as moving along a menu bar does.
      later(
        () => {
          if (current()) quiet.current = true;
          setOpen({ step, by: "hover" });
        },
        opened ? 0 : openDelay,
      );
    },
    /** The pointer left a step or its menu. */
    leave(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      held.current = null;
      if (current()?.by !== "hover") return clearTimeout(timer.current);
      later(() => {
        quiet.current = true;
        setOpen(null);
      }, closeDelay);
    },
    /**
     * The pointer came onto a step's open menu: it stays. Only that: a menu closing (a pick) is still under the
     * pointer as it fades, and must not open again.
     */
    enterMenu(step: number, event: PointerEvent) {
      if (event.pointerType === "mouse" && current()?.step === step) clearTimeout(timer.current);
    },
    /** A press on a step's name: it goes to that page, so its menu doesn't open (or reopen there) under the pointer. */
    hold(step: number) {
      held.current = step;
      clearTimeout(timer.current);
    },
    /** A press on a step's caret: a menu the pointer opened stays open (Radix would toggle it shut). */
    press(step: number, event: PointerEvent) {
      const opened = current();
      if (opened?.step !== step || opened.by !== "hover") return;
      event.preventDefault();
      clearTimeout(timer.current);
      setOpen({ step, by: "press" });
    },
    /** Radix opening or closing a menu: a press, a key, Escape, a pick, a click outside. */
    change(step: number, next: boolean) {
      clearTimeout(timer.current);
      quiet.current = false;
      if (next) setOpen({ step, by: "press" });
      else if (current()?.step === step) setOpen(null);
    },
    /** A menu finished closing: whether to leave focus where it is (see `quiet`). */
    keepFocus() {
      const keep = quiet.current;
      quiet.current = false;
      return keep;
    },
  };
}
type HoverMenus = ReturnType<typeof useHoverMenus>;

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
  const menus = useHoverMenus();

  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      {/* One highlight glides between the steps, as in the top nav. */}
      <HoverGlide items="[data-step]" className="min-w-0">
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
              <Segment segment={segment} step={index} menus={menus} />
            </li>
          ))}
        </ol>
      </HoverGlide>
    </nav>
  );
}

const focusInside = "focus-visible:-outline-offset-2";

function Segment({ segment, step, menus }: { segment: BarSegment; step: number; menus: HoverMenus }) {
  const { label, short, href, current, menuLabel, menu } = segment;
  // The menu opens under the step's name, not only its caret.
  const link = useRef<HTMLAnchorElement>(null);
  const area = useRef<HTMLSpanElement>(null);
  const [alignOffset, setAlignOffset] = useState(0);
  const open = menus.open?.step === step;
  // Measured as it opens, however it opens.
  useLayoutEffect(() => {
    if (open) setAlignOffset(-(link.current?.offsetWidth ?? 0));
  }, [open]);
  return (
    // Not modal: the other steps must keep getting the pointer, to switch menus on hover.
    <DropdownMenu.Root modal={false} open={open} onOpenChange={(next) => menus.change(step, next)}>
      {/* The step (its name and caret) is where hovering opens the menu. */}
      <span
        ref={area}
        data-step=""
        className="flex items-center"
        onPointerEnter={(event) => menus.enter(step, event)}
        onPointerLeave={menus.leave}
      >
        {href ? (
          <Link
            ref={link}
            href={href as Route}
            onPointerDown={() => menus.hold(step)}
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
          onPointerDown={(event) => menus.press(step, event)}
          className={cn(
            "group inline-flex h-7 shrink-0 items-center gap-1 text-ink-muted transition-colors hover:text-ink",
            "data-[state=open]:text-ink",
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
      </span>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          alignOffset={alignOffset}
          sideOffset={8}
          collisionPadding={8}
          onPointerEnter={(event) => menus.enterMenu(step, event)}
          onPointerLeave={menus.leave}
          onCloseAutoFocus={(event) => menus.keepFocus() && event.preventDefault()}
          // A press on its own step isn't outside: the caret decides (a hover-opened menu stays, see `press`), and
          // the name's link closes it by going to its page.
          onPointerDownOutside={(event) => area.current?.contains(event.target as Node) && event.preventDefault()}
          className={cn(
            "z-50 max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))] w-max max-w-[min(24rem,calc(100vw-1rem))] min-w-56",
            "origin-(--radix-dropdown-menu-content-transform-origin) overflow-y-auto border border-lp-line bg-lp-panel p-1 shadow-float",
            "data-[state=closed]:animate-[nav-out_120ms_ease-in] data-[state=open]:animate-[nav-in_180ms_var(--ease-out)]",
          )}
        >
          {/* One highlight glides between the items, as in the top nav's menus. */}
          <HoverGlide items='[role="menuitem"]'>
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
                        "text-[13px] transition-colors duration-100 data-[highlighted]:text-ink",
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
                      className="group flex items-center justify-between gap-6 px-2.5 py-1.5 font-mono text-[11px] text-ink-muted transition-colors duration-100 outline-none select-none data-[highlighted]:text-ink"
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
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
