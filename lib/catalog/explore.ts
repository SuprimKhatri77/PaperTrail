import type { Route } from "next";

import { SLUG_PATTERN } from "./slug";

/*
 * The /papers explorer: every published paper and note in one table, with
 * filters in the URL so a filtered view can be shared and works without
 * JavaScript.
 *
 *   /papers?q=micro&kind=paper&where=u/pokhara-university/bca&year=2024&sort=views&page=2
 *
 * `where` mirrors the public paths: u/<university>, u/<university>/<program>
 * or class/<class>.
 */

export const papersHref = "/papers" as Route;
export const EXPLORE_PAGE_SIZE = 50;

export const exploreKinds = ["paper", "note", "syllabus"] as const;
export type ExploreKind = (typeof exploreKinds)[number];
export const exploreKindLabel: Record<ExploreKind, string> = { paper: "Paper", note: "Note", syllabus: "Syllabus" };

export const exploreSorts = ["added", "year", "views", "downloads"] as const;
export type ExploreSort = (typeof exploreSorts)[number];

export type ExploreWhere =
  | { kind: "university"; university: string }
  | { kind: "program"; university: string; program: string }
  | { kind: "class"; schoolClass: string };

export type ExploreFilters = {
  q: string;
  kind: ExploreKind | null;
  where: ExploreWhere | null;
  year: number | null;
  sort: ExploreSort;
  page: number;
};

type SearchParams = Record<string, string | string[] | undefined>;

const MAX_QUERY_LENGTH = 100;
const MAX_PAGE = 1000;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function oneOf<T extends string>(options: readonly T[], value: string): T | null {
  return (options as readonly string[]).includes(value) ? (value as T) : null;
}

export function parseWhere(value: string): ExploreWhere | null {
  const parts = value.split("/");
  if (!parts.slice(1).every((part) => part.length <= 80 && SLUG_PATTERN.test(part))) return null;
  if (parts[0] === "u" && parts.length === 2) return { kind: "university", university: parts[1] };
  if (parts[0] === "u" && parts.length === 3) return { kind: "program", university: parts[1], program: parts[2] };
  if (parts[0] === "class" && parts.length === 2) return { kind: "class", schoolClass: parts[1] };
  return null;
}

export function formatWhere(where: ExploreWhere) {
  if (where.kind === "university") return `u/${where.university}`;
  if (where.kind === "program") return `u/${where.university}/${where.program}`;
  return `class/${where.schoolClass}`;
}

/** Reads the filters from the URL; anything malformed falls back to "no filter". */
export function parseExploreParams(params: SearchParams): ExploreFilters {
  const year = Number(first(params.year));
  const page = Number(first(params.page));
  return {
    q: first(params.q).slice(0, MAX_QUERY_LENGTH),
    kind: oneOf(exploreKinds, first(params.kind)),
    where: parseWhere(first(params.where)),
    // Same range as the resources_year_range check (Nepali exams use BS years).
    year: Number.isInteger(year) && year >= 1950 && year <= 2200 ? year : null,
    sort: oneOf(exploreSorts, first(params.sort)) ?? "added",
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export function hasActiveFilters(filters: ExploreFilters) {
  return Boolean(filters.q || filters.kind || filters.where || filters.year);
}

/** The explorer URL for these filters; default values are left out. */
export function exploreHref(filters: ExploreFilters, change: Partial<ExploreFilters> = {}) {
  const next = { ...filters, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.kind) params.set("kind", next.kind);
  if (next.where) params.set("where", formatWhere(next.where));
  if (next.year) params.set("year", String(next.year));
  if (next.sort !== "added") params.set("sort", next.sort);
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  // Slashes in `where` read better unescaped and are valid in a query string.
  return (query ? `${papersHref}?${query.replaceAll("%2F", "/")}` : papersHref) as Route;
}
