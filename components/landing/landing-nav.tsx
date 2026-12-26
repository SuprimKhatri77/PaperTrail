"use client";

import {
  ArrowRight,
  Buildings,
  CaretDown,
  Files,
  GraduationCap,
  List,
  MagnifyingGlass,
  PencilLine,
  PresentationChart,
  Tag,
  Toolbox,
  UploadSimple,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { Dialog, NavigationMenu } from "radix-ui";
import { useId, useRef, useState, type ReactNode } from "react";

import { toolIcons } from "@/components/file-tools/tool-icon";
import { LogoMark } from "@/components/logo";
import { SearchKeyButton, KeyLink } from "@/components/landing/key-link";
import { preloadPalette, useOpenPalette } from "@/components/site/command-palette";
import { MyDocumentsLink, MyDocumentsMenuLink } from "@/components/site/my-documents-link";
import { HoverGlide } from "@/components/ui/hover-glide";
import { fileToolHref, fileTools, fileToolsHref } from "@/lib/file-tools/catalog";
import { contactMessage, payment, whatsappHref } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export type NavUniversity = {
  slug: string;
  name: string;
  shortName: string | null;
  items: number;
  /** All its programs; only the first few are in `programs`. */
  programCount: number;
  programs: { slug: string; label: string; items: number }[];
};
export type NavClass = {
  slug: string;
  name: string;
  items: number;
  /** Classes 11 and 12: their streams, each with the items its filtered class page lists. */
  streams: { slug: string; name: string; items: number }[];
};

/** "12 items", or "No papers yet" for a place listed before its papers arrive (empty ones are listed last). */
function itemsLabel(items: number) {
  return items === 0 ? "No papers yet" : `${items} ${items === 1 ? "item" : "items"}`;
}
/** How many universities and classes exist, for the "All …" links. */
export type NavTotals = { universities: number; classes: number };

const browse = [
  { href: "/papers", label: "Papers and notes", text: "Every item in one filterable table", Icon: Files },
  { href: "/universities", label: "Universities", text: "Courses, semesters and subjects", Icon: Buildings },
  { href: "/classes", label: "School classes", text: "Board papers by class and subject", Icon: GraduationCap },
  { href: "/search", label: "Search", text: "Subjects, codes, years and exams", Icon: MagnifyingGlass },
  {
    href: "/proposal-report",
    label: "Proposal & report",
    text: "Write it in your university's format",
    Icon: PencilLine,
  },
  { href: "/slides", label: "Slides", text: "Presentation slides for any class", Icon: PresentationChart },
  // Opens the "Send it in" panel (SendPaperButton) where the page has it; elsewhere (the writer, admin sign-in) the home
  // page opens it.
  { href: "/#send-paper", label: "Send a paper", text: "A past paper or notes we don't have", Icon: UploadSimple },
] as const;

const triggerClasses =
  "group inline-flex h-8 items-center gap-1 px-2.5 text-[13px] text-ink-soft transition-colors hover:text-ink " +
  "data-[state=open]:text-ink focus-visible:outline-2 focus-visible:outline-accent";

const contentClasses =
  "absolute top-0 left-0 w-full sm:w-auto " +
  "data-[motion=from-start]:animate-[nav-from-start_220ms_var(--ease-out)] data-[motion=from-end]:animate-[nav-from-end_220ms_var(--ease-out)] " +
  "data-[motion=to-start]:animate-[nav-to-start_220ms_var(--ease-out)] data-[motion=to-end]:animate-[nav-to-end_220ms_var(--ease-out)]";

function Trigger({ children }: { children: ReactNode }) {
  return (
    <NavigationMenu.Trigger className={triggerClasses}>
      {children}
      <CaretDown
        size={11}
        aria-hidden
        className="transition-transform duration-200 ease-out group-data-[state=open]:-rotate-180"
      />
    </NavigationMenu.Trigger>
  );
}

function MenuLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <NavigationMenu.Link asChild>
      {/* The tools are heavy pages and rarely the next click: fetched on click only. */}
      <Link href={href as Route} prefetch={href.startsWith("/tools/") ? false : undefined} className={className}>
        {children}
      </Link>
    </NavigationMenu.Link>
  );
}

/** "Learn more →" in mono, with the arrow nudging on hover. */
function More({ children = "Learn more" }: { children?: ReactNode }) {
  return (
    <span className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted transition-colors group-hover:text-ink">
      {children}
      <ArrowRight size={11} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </span>
  );
}

export function LandingNav({
  universities,
  classes,
  totals,
}: {
  universities: NavUniversity[];
  classes: NavClass[];
  totals: NavTotals;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-lp-line bg-lp-bg/85 backdrop-blur-md supports-[backdrop-filter]:bg-lp-bg/70">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Hernehoraa, home" className="inline-flex shrink-0 items-center text-ink">
          <LogoMark className="h-6" />
        </Link>

        <NavigationMenu.Root delayDuration={60} className="relative mx-auto hidden lg:block" aria-label="Main">
          <HoverGlide items="button, a[href]">
            <NavigationMenu.List className="flex items-center">
              <NavigationMenu.Item>
                <Trigger>Browse</Trigger>
                <NavigationMenu.Content className={contentClasses}>
                  <HoverGlide items="a[href]" className="grid w-[680px] grid-cols-[220px_1fr]">
                    <ul className="border-r border-lp-line p-2">
                      {browse.map(({ href, label, Icon }) => (
                        <li key={href}>
                          <MenuLink
                            href={href}
                            className="flex items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink-soft transition-colors hover:text-ink"
                          >
                            <Icon size={15} aria-hidden className="text-ink-muted" />
                            {label}
                          </MenuLink>
                        </li>
                      ))}
                    </ul>
                    <div className="grid grid-rows-2">
                      <MenuLink href="/papers" className="group relative block border-b border-lp-line p-4">
                        <p className="text-[13px] font-medium text-ink">Papers explorer</p>
                        <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-ink-muted">
                          Every paper and note in one table. Filter by place, kind and year; sort by views.
                        </p>
                        <More />
                        <FilterSketch />
                      </MenuLink>
                      <MenuLink href="/#tools" className="group relative block p-4">
                        <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
                          Peek viewer <span className="bg-lp-mark px-1 font-mono text-[10px] text-ink">j / k</span>
                        </p>
                        <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-ink-muted">
                          Open a paper beside the list and step through the rest without leaving it.
                        </p>
                        <More />
                        <PeekSketch />
                      </MenuLink>
                    </div>
                  </HoverGlide>
                </NavigationMenu.Content>
              </NavigationMenu.Item>

              <NavigationMenu.Item>
                <Trigger>Universities</Trigger>
                <NavigationMenu.Content className={contentClasses}>
                  <HoverGlide items="a[href]" className="w-[640px] p-2">
                    {universities.length === 0 ? (
                      <MenuEmpty
                        title="No universities yet"
                        detail="Universities show up here as their papers are added."
                      />
                    ) : null}
                    <ul className="grid grid-cols-2 gap-px">
                      {universities.map((university) => (
                        <li key={university.slug} className="p-3">
                          <MenuLink
                            href={`/u/${university.slug}`}
                            className="group flex items-baseline justify-between gap-3 text-[13px] font-medium text-ink"
                          >
                            <span className="underline-offset-4 group-hover:underline">{university.name}</span>
                            <span className="font-mono text-[11px] font-normal text-ink-muted">
                              {itemsLabel(university.items)}
                            </span>
                          </MenuLink>
                          {/* Programs hang off the university with tree(1)-style connectors. */}
                          <ul className="lp-tree mt-1.5">
                            {university.programs.map((program) => (
                              <li key={program.slug}>
                                <MenuLink
                                  href={`/u/${university.slug}/${program.slug}`}
                                  className="flex items-baseline justify-between gap-3 py-1 pr-1 pl-1.5 text-[12.5px] text-ink-soft transition-colors hover:text-ink"
                                >
                                  {program.label}
                                  <span className="font-mono text-[10.5px] text-ink-muted">{program.items}</span>
                                </MenuLink>
                              </li>
                            ))}
                            {university.programCount > university.programs.length ? (
                              <li>
                                <MenuLink
                                  href={`/u/${university.slug}`}
                                  className="block py-1 pr-1 pl-1.5 font-mono text-[11px] text-ink-muted transition-colors hover:text-ink"
                                >
                                  +{university.programCount - university.programs.length} more
                                </MenuLink>
                              </li>
                            ) : null}
                          </ul>
                        </li>
                      ))}
                    </ul>
                    {totals.universities > 0 ? (
                      <MenuLink
                        href="/universities"
                        className="group mt-1 flex items-center justify-between border-t border-lp-line px-3 pt-2.5 pb-1"
                      >
                        <More>All universities</More>
                        <span className="mt-3 font-mono text-[11px] text-ink-muted">{totals.universities}</span>
                      </MenuLink>
                    ) : null}
                  </HoverGlide>
                </NavigationMenu.Content>
              </NavigationMenu.Item>

              <NavigationMenu.Item>
                <Trigger>School</Trigger>
                <NavigationMenu.Content className={contentClasses}>
                  <HoverGlide items="a[href]" className="w-[560px] p-2">
                    {classes.length === 0 ? (
                      <MenuEmpty
                        title="No school classes yet"
                        detail="Classes show up here as their papers are added."
                      />
                    ) : null}
                    <ul className="grid grid-cols-2 gap-px">
                      {classes.map((schoolClass) => (
                        <li key={schoolClass.slug} className="p-3">
                          <MenuLink
                            href={`/class/${schoolClass.slug}`}
                            className="group flex items-baseline justify-between gap-3 text-[13px] font-medium text-ink"
                          >
                            <span className="underline-offset-4 group-hover:underline">{schoolClass.name}</span>
                            <span className="font-mono text-[11px] font-normal text-ink-muted">
                              {itemsLabel(schoolClass.items)}
                            </span>
                          </MenuLink>
                          {/* Streams hang off their class like a university's programs; each opens the class page filtered to it. */}
                          {schoolClass.streams.length > 0 ? (
                            <ul className="lp-tree mt-1.5">
                              {schoolClass.streams.map((stream) => (
                                <li key={stream.slug}>
                                  <MenuLink
                                    href={`/class/${schoolClass.slug}?group=${stream.slug}`}
                                    className="flex items-baseline justify-between gap-3 py-1 pr-1 pl-1.5 text-[12.5px] text-ink-soft transition-colors hover:text-ink"
                                  >
                                    {stream.name}
                                    <span className="font-mono text-[10.5px] text-ink-muted">{stream.items}</span>
                                  </MenuLink>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    {totals.classes > 0 ? (
                      <MenuLink
                        href="/classes"
                        className="group mt-1 flex items-center justify-between border-t border-lp-line px-3 pt-2.5 pb-1"
                      >
                        <More>All school classes</More>
                        <span className="mt-3 font-mono text-[11px] text-ink-muted">{totals.classes}</span>
                      </MenuLink>
                    ) : null}
                  </HoverGlide>
                </NavigationMenu.Content>
              </NavigationMenu.Item>

              <NavigationMenu.Item>
                <Trigger>Tools</Trigger>
                <NavigationMenu.Content className={contentClasses}>
                  <HoverGlide items="a[href]" className="grid w-[660px] grid-cols-[230px_1fr]">
                    <ul className="grid content-start gap-px border-r border-lp-line p-2">
                      {writingTools.map(({ href, label, text, Icon }) => (
                        <li key={href}>
                          <MenuLink href={href} className="group flex gap-2.5 px-2.5 py-2.5">
                            <Icon size={16} aria-hidden className="mt-px shrink-0 text-ink-muted" />
                            <span>
                              <span className="block text-[13px] font-medium text-ink">{label}</span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{text}</span>
                            </span>
                          </MenuLink>
                        </li>
                      ))}
                    </ul>
                    <div className="p-2">
                      <p className="px-2.5 pt-1.5 pb-1 font-mono text-[11px] text-ink-muted">
                        Free file tools · nothing uploaded
                      </p>
                      <ul className="grid grid-cols-2 gap-px">
                        {fileTools.map((tool) => {
                          const Icon = toolIcons[tool.slug];
                          return (
                            <li key={tool.slug}>
                              <MenuLink
                                href={fileToolHref(tool.slug)}
                                className="flex items-center gap-2 px-2.5 py-2 text-[13px] text-ink-soft transition-colors hover:text-ink"
                              >
                                <Icon size={15} aria-hidden className="text-ink-muted" />
                                {tool.name}
                              </MenuLink>
                            </li>
                          );
                        })}
                      </ul>
                      <MenuLink
                        href={fileToolsHref}
                        className="group mt-1 flex items-center justify-between border-t border-lp-line px-2.5 pt-2.5 pb-1"
                      >
                        <More>All free tools</More>
                      </MenuLink>
                    </div>
                  </HoverGlide>
                </NavigationMenu.Content>
              </NavigationMenu.Item>

              {[
                ["/pricing", "Pricing"],
                ["/#how", "How it works"],
                ["/#why", "Why Hernehoraa"],
                ["/#faq", "FAQ"],
                ["/#send-paper", "Send a paper"],
              ].map(([href, label]) => (
                <NavigationMenu.Item key={href}>
                  <MenuLink href={href} className={triggerClasses}>
                    {label}
                  </MenuLink>
                </NavigationMenu.Item>
              ))}

              <NavigationMenu.Indicator className="top-full z-10 flex h-2 items-end justify-center overflow-hidden transition-[width,transform] duration-200 ease-out data-[state=hidden]:animate-[fade-out_150ms] data-[state=visible]:animate-fade">
                <span className="relative top-[60%] size-2.5 rotate-45 border-t border-l border-lp-line bg-lp-panel" />
              </NavigationMenu.Indicator>
            </NavigationMenu.List>
          </HoverGlide>

          <div className="absolute top-full left-1/2 mt-2 -translate-x-1/2">
            <NavigationMenu.Viewport className="relative h-(--radix-navigation-menu-viewport-height) w-(--radix-navigation-menu-viewport-width) origin-top overflow-hidden border border-lp-line bg-lp-panel shadow-float transition-[width,height] duration-250 ease-out data-[state=closed]:animate-[nav-out_160ms_ease-in] data-[state=open]:animate-[nav-in_200ms_var(--ease-out)]" />
          </div>
        </NavigationMenu.Root>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <MyDocumentsLink className="h-8 max-sm:hidden" />
          <SearchKeyButton className="hidden h-8 sm:inline-flex">Search</SearchKeyButton>
          <KeyLink href="/papers" shortcut="l" tone="dark" className="h-8 max-sm:hidden">
            Open library
          </KeyLink>
          <MobileMenu universities={universities} classes={classes} totals={totals} />
        </div>
      </div>
    </header>
  );
}

/** Tiny line drawing of filter chips and rows (decoration). */
function FilterSketch() {
  return (
    <span aria-hidden className="pointer-events-none absolute top-4 right-4 grid w-[150px] gap-1.5 opacity-80">
      <span className="flex gap-1">
        {["kind", "place", "year"].map((chip) => (
          <span key={chip} className="border border-lp-line bg-paper px-1.5 py-px font-mono text-[9px] text-ink-muted">
            {chip}
          </span>
        ))}
      </span>
      {[90, 70, 82, 55].map((width) => (
        <span key={width} className="flex items-center gap-1.5">
          <span className="h-1.5 bg-ink/15" style={{ width: `${width}%` }} />
          <span className="h-1.5 w-3 bg-chart-1/50" />
        </span>
      ))}
    </span>
  );
}

function PeekSketch() {
  return (
    <span aria-hidden className="pointer-events-none absolute top-4 right-4 flex h-[68px] w-[150px] gap-1 opacity-80">
      <span className="grid flex-1 content-start gap-1.5 pt-1">
        {[80, 65, 90, 70, 60].map((width, index) => (
          <span
            key={index}
            className={cn("h-1.5", index === 1 ? "bg-chart-1/60" : "bg-ink/15")}
            style={{ width: `${width}%` }}
          />
        ))}
      </span>
      <span className="grid w-[62px] content-start gap-1 border border-lp-line bg-paper p-1.5">
        <span className="h-1.5 w-4/5 bg-ink/30" />
        {[90, 75, 85, 60].map((width) => (
          <span key={width} className="h-1 bg-ink/12" style={{ width: `${width}%` }} />
        ))}
      </span>
    </span>
  );
}

/** The Tools menu's left column: the writer and the slides (the file tools fill the right). */
const writingTools = [
  {
    href: "/proposal-report",
    label: "Proposal & report",
    text: "Your project or internship report in your university's format",
    Icon: PencilLine,
  },
  { href: "/slides", label: "Slides", text: "Presentation slides for any class", Icon: PresentationChart },
] as const;

/** The pages a tile in the phone menu leads to (the universities and classes get their own folding sections). */
const menuTiles = [
  { href: "/papers", label: "Papers and notes", Icon: Files },
  { href: "/proposal-report", label: "Proposal & report", Icon: PencilLine },
  { href: "/tools", label: "Free tools", Icon: Toolbox },
  { href: "/pricing", label: "Pricing", Icon: Tag },
] as const;

/**
 * The phone menu: a search field, the main pages as tiles, universities and school classes as folding sections
 * (closed, so the menu fits about one screen), and the about links with WhatsApp at the foot.
 */
function MobileMenu({
  universities,
  classes,
  totals,
}: {
  universities: NavUniversity[];
  classes: NavClass[];
  totals: NavTotals;
}) {
  const [open, setOpen] = useState(false);
  const openPalette = useOpenPalette();
  // Set when the search field hands over to the palette, so closing the menu doesn't pull focus back to its button.
  const toPalette = useRef(false);
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Open menu"
        className="inline-flex size-8 items-center justify-center border border-lp-line bg-lp-panel text-ink lg:hidden"
      >
        <List size={16} aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/25 data-[state=closed]:animate-scrim-out data-[state=open]:animate-scrim-in lg:hidden" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            if (!toPalette.current) return;
            toPalette.current = false;
            event.preventDefault();
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-80 max-w-[88vw] flex-col overflow-y-auto overscroll-contain border-l border-lp-line bg-lp-bg shadow-float outline-none data-[state=closed]:animate-drawer-out-right data-[state=open]:animate-drawer-in-right lg:hidden"
        >
          <div className="flex items-center justify-between px-5 pt-4 pb-3">
            <Link href="/" onClick={close} aria-label="Hernehoraa home" className="text-ink">
              <LogoMark className="h-6" />
            </Link>
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Dialog.Close
              aria-label="Close menu"
              className="-mr-2 inline-flex size-9 items-center justify-center text-ink-muted hover:text-ink"
            >
              <X size={18} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Search, pages, universities and school classes</Dialog.Description>

          <div className="px-5">
            <a
              href="/search"
              onPointerEnter={preloadPalette}
              onFocus={preloadPalette}
              onClick={(event) => {
                if (!openPalette || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
                  close();
                  return;
                }
                event.preventDefault();
                toPalette.current = true;
                close();
                openPalette();
              }}
              className="flex h-11 items-center gap-2.5 border border-lp-line bg-lp-panel px-3 text-[14px] text-ink-muted transition-colors hover:border-ink/30 hover:text-ink"
            >
              <MagnifyingGlass size={16} aria-hidden />
              Search subjects, codes, years
            </a>
          </div>

          <nav
            aria-label="Main"
            className="flex-1 px-5 pt-4"
            onClick={(event) => (event.target as HTMLElement).closest("a") && close()}
          >
            <MyDocumentsMenuLink />
            <ul className="grid grid-cols-2 border-t border-l border-lp-line">
              {menuTiles.map(({ href, label, Icon }) => (
                <li key={href} className="border-r border-b border-lp-line">
                  <Link
                    href={href as Route}
                    className="flex h-full min-h-[4.75rem] flex-col justify-between gap-3 bg-lp-panel p-3 text-[14px] leading-tight text-ink transition-colors hover:bg-paper active:bg-paper"
                  >
                    <Icon size={18} aria-hidden className="text-ink-muted" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-3">
              <Fold label="Universities" count={totals.universities}>
                {universities.length === 0 ? (
                  <MobileEmpty>No universities yet. They show up here as their papers are added.</MobileEmpty>
                ) : (
                  <ul>
                    {universities.map((university) => (
                      <li key={university.slug} className="border-t border-lp-line py-3 first:border-t-0 first:pt-1">
                        <Link
                          href={`/u/${university.slug}` as Route}
                          className="flex items-baseline justify-between gap-3 text-[15px] font-medium text-ink"
                        >
                          {university.name}
                          {university.items > 0 ? (
                            <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                              {itemsLabel(university.items)}
                            </span>
                          ) : null}
                        </Link>
                        <SubLinks
                          links={[
                            ...university.programs.map((program) => ({
                              href: `/u/${university.slug}/${program.slug}`,
                              label: program.label,
                            })),
                            ...(university.programCount > university.programs.length
                              ? [
                                  {
                                    href: `/u/${university.slug}`,
                                    label: `+${university.programCount - university.programs.length} more →`,
                                    more: true,
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                {totals.universities > 0 ? <AllLink href="/universities">All universities</AllLink> : null}
              </Fold>
              <Fold label="School classes" count={totals.classes}>
                {classes.length === 0 ? (
                  <MobileEmpty>No school classes yet. They show up here as their papers are added.</MobileEmpty>
                ) : (
                  <ul>
                    {classes.map((schoolClass) => (
                      <li key={schoolClass.slug} className="border-t border-lp-line py-3 first:border-t-0 first:pt-1">
                        <Link
                          href={`/class/${schoolClass.slug}` as Route}
                          className="flex items-baseline justify-between gap-3 text-[15px] font-medium text-ink"
                        >
                          {schoolClass.name}
                          {schoolClass.items > 0 ? (
                            <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                              {itemsLabel(schoolClass.items)}
                            </span>
                          ) : null}
                        </Link>
                        <SubLinks
                          links={schoolClass.streams.map((stream) => ({
                            href: `/class/${schoolClass.slug}?group=${stream.slug}`,
                            label: stream.name,
                          }))}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                {totals.classes > 0 ? <AllLink href="/classes">All school classes</AllLink> : null}
              </Fold>
            </div>

            <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-ink-muted">
              {[
                ["/#how", "How it works"],
                ["/#why", "Why Hernehoraa"],
                ["/#faq", "FAQ"],
                ["/#send-paper", "Send a paper"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href as Route} className="py-1 underline-offset-4 hover:text-ink hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-6 border-t border-lp-line px-5 py-4">
            <a
              href={whatsappHref(contactMessage)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              className="flex items-center gap-3 text-[14px] text-ink"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#25D366] text-white">
                <WhatsappLogo size={20} weight="fill" aria-hidden />
              </span>
              <span className="min-w-0">
                Questions? Message us
                <span className="block font-mono text-[11px] text-ink-muted">{payment.whatsapp} on WhatsApp</span>
              </span>
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A folding section of the phone menu, closed at first. */
function Fold({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-b border-lp-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 py-3.5 text-left text-[15px] font-medium text-ink"
      >
        {label}
        {count > 0 ? <span className="font-mono text-[11px] font-normal text-ink-muted">{count}</span> : null}
        <CaretDown
          size={14}
          aria-hidden
          className={cn(
            "ml-auto text-ink-muted transition-transform duration-200 ease-out motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-250 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pb-3">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * A place's programs or streams in two columns, indented beside a line so they read as belonging to it (a wrapped
 * line of dotted links broke mid-list).
 */
function SubLinks({ links }: { links: { href: string; label: string; more?: boolean }[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="mt-1.5 ml-0.5 grid grid-cols-2 gap-x-4 border-l border-lp-line pl-3">
      {links.map((link) => (
        <li key={link.href} className="min-w-0">
          <Link
            href={link.href as Route}
            className={cn(
              "block truncate py-1.5 text-ink-soft transition-colors hover:text-ink",
              link.more ? "font-mono text-[12px] text-ink-muted" : "text-[14px]",
            )}
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AllLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href as Route} className="mt-1 inline-block py-1.5 font-mono text-[12px] text-ink-muted hover:text-ink">
      {children} →
    </Link>
  );
}

/** A dropdown with nothing to list yet: say so instead of an empty panel. */
function MenuEmpty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="px-3 py-5">
      <p className="text-[13px] font-medium text-ink">{title}</p>
      <p className="mt-1 text-[12.5px] text-ink-muted">{detail}</p>
    </div>
  );
}

function MobileEmpty({ children }: { children: ReactNode }) {
  return <p className="py-1.5 text-[14px] leading-snug text-ink-muted">{children}</p>;
}
