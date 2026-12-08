import { type SQL, sql } from "drizzle-orm";

import { normalizeSearch, toPrefixQuery } from "@/lib/catalog/search-query";

/**
 * "Every word appears as a prefix" against a generated `search` tsvector
 * (or several joined with ||), for list search boxes. Undefined when the
 * input has nothing searchable, so it drops out of an and(...).
 */
export function matchesSearch(vector: SQL | SQL.Aliased | unknown, input: string): SQL | undefined {
  const normalized = normalizeSearch(input);
  if (!normalized) return undefined;
  return sql`${vector} @@ to_tsquery('simple', ${toPrefixQuery(normalized)})`;
}
