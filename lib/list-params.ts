/*
 * Lists that search, filter and paginate on the server: the state lives in
 * the URL (?q=micro&status=draft&page=2), pages read it with these helpers
 * and query one page at a time, and <ListToolbar> / <Pagination> write it.
 */

export const PAGE_SIZE = 25;
const MAX_PAGE = 1000;
const MAX_QUERY_LENGTH = 100;

export type SearchParams = Record<string, string | string[] | undefined>;

/** One choice in a searchable filter dropdown (<SearchSelect>), and a page of them. */
export type FilterOption = { value: string; label: string; detail: string | null };
export type FilterOptionsPage = { options: FilterOption[]; nextPage: number | null };
/** How many options a searchable filter loads at a time. */
export const FILTER_PAGE_SIZE = 20;

/** The first value of a query parameter, trimmed ("" when missing). */
export function param(params: SearchParams, key: string) {
  const value = params[key];
  return ((Array.isArray(value) ? value[0] : value) ?? "").trim().slice(0, MAX_QUERY_LENGTH);
}

/** `value` when it is one of `options`, else null. */
export function oneOf<T extends string>(options: readonly T[], value: string): T | null {
  return (options as readonly string[]).includes(value) ? (value as T) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID.test(value);
}

/** A uuid parameter, or null when missing or malformed. */
export function uuidParam(params: SearchParams, key: string) {
  const value = param(params, key);
  return isUuid(value) ? value : null;
}

/** The 1-based page number; anything malformed is page 1. */
export function pageParam(params: SearchParams) {
  const page = Number(param(params, "page"));
  return Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1;
}

export function pageOffset(page: number, size = PAGE_SIZE) {
  return (page - 1) * size;
}

export function pageCount(total: number, size = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}

/**
 * The same list with some parameters changed (null or "" removes one).
 * Page 1 is left out, so links stay short.
 */
export function listHref(pathname: string, params: SearchParams, change: Record<string, string | number | null> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) query.set(key, first);
  }
  for (const [key, value] of Object.entries(change)) {
    if (value === null || value === "") query.delete(key);
    else query.set(key, String(value));
  }
  if (query.get("page") === "1") query.delete("page");
  const search = query.toString();
  return search ? `${pathname}?${search}` : pathname;
}

/**
 * For short lists already loaded on the server (a program's subjects): true
 * when every word of `q` appears in one of the texts, ignoring case.
 */
export function matchesWords(q: string, ...texts: (string | null | undefined)[]) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = texts.filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** One page of a list already in memory, for bounded lists filtered on the server. */
export function slicePage<T>(rows: T[], page: number, size = PAGE_SIZE) {
  return rows.slice(pageOffset(page, size), pageOffset(page, size) + size);
}
