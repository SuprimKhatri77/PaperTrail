"use client";

import { CaretRight, Files, House, MagnifyingGlass, PencilLine, PresentationChart } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import {
  classesHref,
  classHref,
  programHref,
  subjectHref,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import type { TermSystem } from "@/lib/db/schema";
import { termLabel, termSlug } from "@/lib/catalog/terms";
import { cn } from "@/lib/utils";

export type TreeSubject = { slug: string; name: string };
/** A branch whose subjects load when it opens: one term of a program, or a class. */
export type TreePlace = { programId: string; term: number } | { classId: string };
export type TreeUniversity = {
  slug: string;
  name: string;
  shortName: string | null;
  programs: {
    id: string;
    slug: string;
    name: string;
    shortName: string | null;
    termSystem: TermSystem;
    termCount: number;
    /** Subjects per term (index 0 is term 1); the subjects load when a term opens. */
    subjectCounts: number[];
  }[];
};
export type TreeClass = { id: string; slug: string; name: string; subjectCount: number };

/** A branch's subjects in React Query: ["tree-subjects", "program=<id>&term=3"] or [..., "class=<id>"]. */
function treeSubjectsKey(place: TreePlace) {
  return [
    "tree-subjects",
    "classId" in place ? `class=${place.classId}` : `program=${place.programId}&term=${place.term}`,
  ];
}

async function fetchSubjects(place: TreePlace): Promise<TreeSubject[]> {
  const response = await fetch(`/api/catalog/subjects?${treeSubjectsKey(place)[1]}`);
  if (!response.ok) throw new Error("Could not load subjects");
  return (await response.json()).subjects;
}

/**
 * Hands the tree subjects a page already has (a program's terms, a class),
 * so opening that branch in the sidebar needs no request. Renders nothing.
 * Lists must be in the API's order: by name.
 */
export function TreeSubjectsSeed({ branches }: { branches: { place: TreePlace; subjects: TreeSubject[] }[] }) {
  const queryClient = useQueryClient();
  const signature = JSON.stringify(branches);
  // Branches no open branch is watching yet go in while rendering, so a
  // branch that mounts in this same render finds them (HydrationBoundary does
  // the same). Writing to a query a mounted branch watches would update it
  // mid-render, so those wait for the effect.
  const later = useMemo(() => {
    const cache = queryClient.getQueryCache();
    const rest: typeof branches = [];
    for (const branch of branches) {
      const queryKey = treeSubjectsKey(branch.place);
      if (cache.find({ queryKey, exact: true })?.getObserversCount()) rest.push(branch);
      else queryClient.setQueryData(queryKey, branch.subjects);
    }
    return rest;
    // `signature` stands in for `branches`, a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, signature]);
  useEffect(() => {
    for (const branch of later) queryClient.setQueryData(treeSubjectsKey(branch.place), branch.subjects);
  }, [queryClient, later]);
  return null;
}

const noSubscribe = () => () => {};
/** False on the server and while hydrating, true on every later client render. */
function useHydrated() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/**
 * A branch's subjects, fetched when it opens (one request per branch,
 * cached by React Query and by the server) unless the page already handed
 * them over (TreeSubjectsSeed). Placeholder rows hold the space
 * while they load, so the tree doesn't jump.
 */
function BranchSubjects({
  place,
  expected,
  hrefOf,
  within,
}: {
  place: TreePlace;
  expected: number;
  hrefOf: (subject: string) => string;
  within: (href: string) => boolean;
}) {
  const subjects = useQuery({
    queryKey: treeSubjectsKey(place),
    queryFn: () => fetchSubjects(place),
    staleTime: 5 * 60_000,
  });
  // The server never has the page's seeded subjects when it renders the
  // sidebar (the seed sits in the page, which can render after it), but the
  // client cache may by the time this hydrates. Rows come from the cache only
  // once hydrated, so both first renders agree (skeleton rows).
  const hydrated = useHydrated();
  if (hydrated && subjects.isError) {
    return (
      <li className="flex h-8 items-center px-2 text-[12px] text-ink-muted">
        <button
          type="button"
          onClick={() => subjects.refetch()}
          className="underline underline-offset-2 hover:text-ink"
        >
          Couldn&apos;t load. Retry
        </button>
      </li>
    );
  }
  if (!hydrated || !subjects.data) {
    return Array.from({ length: Math.min(expected, 6) }, (_, index) => (
      <li key={index} aria-hidden className="flex h-8 items-center px-2">
        <span className="skeleton block h-2.5" style={{ width: `${70 - ((index * 13) % 30)}%` }} />
      </li>
    ));
  }
  return subjects.data.map((subject) => {
    const href = hrefOf(subject.slug);
    return <Leaf key={subject.slug} href={href} label={subject.name} active={within(href)} />;
  });
}

const itemClasses = "flex h-8 min-w-0 flex-1 items-center gap-2 px-2 text-[13px] transition-colors duration-100";
// Hover is the sidebar's gliding highlight (HoverGlide), so links only darken.
const idle = "text-ink-soft hover:text-ink";
// The current page's fill and ink bar is one ActiveMarker in the sidebar that slides between links.
const current = "font-medium text-ink";

/** Primary links at the top of the sidebar. */
export function SidebarLinks() {
  return <SidebarLinksView pathname={usePathname()} />;
}

export function SidebarLinksView({ pathname }: { pathname: string | null }) {
  const links = [
    { href: "/overview", label: "Overview", Icon: House, active: pathname === "/overview" },
    { href: "/papers", label: "Papers and notes", Icon: Files, active: pathname === "/papers" },
    { href: "/search", label: "Search", Icon: MagnifyingGlass, active: pathname === "/search" },
    {
      href: "/tools/project-docs",
      label: "Proposal & report",
      Icon: PencilLine,
      active: pathname === "/tools/project-docs",
    },
    { href: "/tools/slides", label: "Slides", Icon: PresentationChart, active: pathname === "/tools/slides" },
  ];
  return (
    <ul className="grid gap-px">
      {links.map(({ href, label, Icon, active }) => (
        <li key={href} className="flex">
          <Link
            href={href as Route}
            aria-current={active ? "page" : undefined}
            className={cn(itemClasses, active ? current : idle)}
          >
            <Icon size={16} weight={active ? "fill" : "regular"} className="shrink-0 text-ink-muted" aria-hidden />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** University › program › term tree plus school classes. Reads the URL, so render it inside Suspense. */
export function CatalogTree(props: { universities: TreeUniversity[]; classes: TreeClass[] }) {
  return <CatalogTreeView {...props} pathname={usePathname()} />;
}

/** The tree; with no pathname (prerendered shell) nothing is highlighted or opened by the URL. */
export function CatalogTreeView({
  universities,
  classes,
  pathname,
}: {
  universities: TreeUniversity[];
  classes: TreeClass[];
  pathname: string | null;
}) {
  // Toggled state wins; otherwise a node is open when the URL is inside it,
  // or (for universities) when there are only a few of them.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const within = (href: string) => pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
  const isOpen = (key: string, auto: boolean) => toggled[key] ?? auto;
  const toggle = (key: string, auto: boolean) => setToggled((state) => ({ ...state, [key]: !isOpen(key, auto) }));

  return (
    <div className="grid grid-cols-1 gap-5">
      {universities.length > 0 ? (
        <Group label="Universities" href={universitiesHref} active={pathname === universitiesHref}>
          {universities.map((university) => {
            const href = universityHref(university.slug);
            const key = `u:${university.slug}`;
            const auto = within(href) || universities.length <= 3;
            return (
              <Node
                key={university.slug}
                href={href}
                label={university.name}
                active={pathname === href}
                open={isOpen(key, auto)}
                onToggle={() => toggle(key, auto)}
              >
                {university.programs.map((program) => {
                  const programPath = programHref(university.slug, program.slug);
                  const programKey = `p:${university.slug}/${program.slug}`;
                  const programAuto = within(programPath);
                  return (
                    <Node
                      key={program.slug}
                      href={programPath}
                      label={program.shortName ?? program.name}
                      active={pathname === programPath}
                      open={isOpen(programKey, programAuto)}
                      onToggle={() => toggle(programKey, programAuto)}
                    >
                      {Array.from({ length: program.termCount }, (_, index) => {
                        const term = index + 1;
                        const termPath = termHref(university.slug, program.slug, program.termSystem, term);
                        const label = termLabel(program.termSystem, term);
                        const expected = program.subjectCounts[index] ?? 0;
                        if (expected === 0) {
                          // Lined up with sibling terms that have a toggle.
                          return (
                            <Leaf
                              key={term}
                              href={termPath}
                              label={label}
                              active={pathname === termPath}
                              inset={program.subjectCounts.some(Boolean)}
                            />
                          );
                        }
                        const termKey = `t:${university.slug}/${program.slug}/${term}`;
                        const termAuto = within(termPath);
                        return (
                          <Node
                            key={term}
                            href={termPath}
                            label={label}
                            active={pathname === termPath}
                            open={isOpen(termKey, termAuto)}
                            onToggle={() => toggle(termKey, termAuto)}
                          >
                            <BranchSubjects
                              place={{ programId: program.id, term }}
                              expected={expected}
                              within={within}
                              hrefOf={(subject) =>
                                subjectHref({
                                  kind: "program",
                                  university: university.slug,
                                  program: program.slug,
                                  term: termSlug(program.termSystem, term),
                                  subject,
                                })
                              }
                            />
                          </Node>
                        );
                      })}
                    </Node>
                  );
                })}
              </Node>
            );
          })}
        </Group>
      ) : null}
      {classes.length > 0 ? (
        <Group label="School" href={classesHref} active={pathname === classesHref}>
          {classes.map((schoolClass) => {
            const href = classHref(schoolClass.slug);
            if (schoolClass.subjectCount === 0) {
              return <Leaf key={schoolClass.slug} href={href} label={schoolClass.name} active={within(href)} inset />;
            }
            const key = `c:${schoolClass.slug}`;
            const auto = within(href);
            return (
              <Node
                key={schoolClass.slug}
                href={href}
                label={schoolClass.name}
                active={pathname === href}
                open={isOpen(key, auto)}
                onToggle={() => toggle(key, auto)}
              >
                <BranchSubjects
                  place={{ classId: schoolClass.id }}
                  expected={schoolClass.subjectCount}
                  within={within}
                  hrefOf={(subject) => subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject })}
                />
              </Node>
            );
          })}
        </Group>
      ) : null}
    </div>
  );
}

function Group({
  label,
  href,
  active,
  children,
}: {
  label: string;
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex h-7 items-center justify-between px-2">
        <p className="font-mono text-[11px] text-ink-muted lowercase">{label}</p>
        <Link
          href={href as Route}
          aria-current={active ? "page" : undefined}
          aria-label={`All ${label.toLowerCase()}`}
          className={cn(
            "px-1 font-mono text-[11px] underline-offset-2 transition-colors hover:text-ink hover:underline",
            active ? "font-medium text-ink" : "text-ink-muted",
          )}
        >
          All
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-px">{children}</ul>
    </div>
  );
}

function Node({
  href,
  label,
  active,
  open,
  onToggle,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
          className="inline-flex size-6 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <CaretRight
            size={11}
            weight="bold"
            className={cn("transition-transform duration-150", open && "rotate-90")}
            aria-hidden
          />
        </button>
        <Link
          href={href as Route}
          aria-current={active ? "page" : undefined}
          className={cn(itemClasses, active ? current : idle)}
        >
          <span className="truncate">{label}</span>
        </Link>
      </div>
      {open ? (
        <ul className="lp-tree ml-3 grid grid-cols-1 animate-[rise_200ms_var(--ease-out)] gap-px [--tree-mid:1rem]">
          {children}
        </ul>
      ) : null}
    </li>
  );
}

/** `inset` lines a top-level leaf up with the labels of expandable rows. */
function Leaf({
  href,
  label,
  active,
  inset = false,
}: {
  href: string;
  label: string;
  active: boolean;
  inset?: boolean;
}) {
  return (
    <li className="flex">
      {inset ? <span aria-hidden className="w-6 shrink-0" /> : null}
      <Link
        href={href as Route}
        aria-current={active ? "page" : undefined}
        className={cn(itemClasses, active ? current : idle)}
      >
        <span className="truncate" title={label}>
          {label}
        </span>
      </Link>
    </li>
  );
}
