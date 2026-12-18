/*
 * A question paper's year, or its years when one PDF holds papers from
 * several: stored as `year` (the newest) and `yearFrom` (the oldest, or
 * null), typed and shown as one value: "2024" or "2022-2024".
 */

export type Years = { year: number; yearFrom: number | null };

/**
 * Reads "2024", or a range: "2022-2024", "2022–2024", "2022 to 2024", or
 * "2022-24" (the years after the first). Full years in either order; the
 * same year twice is one year. Only the shape is checked here, not the
 * bounds. Null for anything else.
 */
export function parseYears(text: string): Years | null {
  const value = text.trim();
  if (/^\d{4}$/.test(value)) return { year: Number(value), yearFrom: null };
  const range = value.match(/^(\d{4})\s*(?:-|–|—|to)\s*(\d{4}|\d{2})$/i);
  if (!range) return null;
  const first = Number(range[1]);
  // "1999-01" is 1999 to 2001.
  const short = Math.floor(first / 100) * 100 + Number(range[2]);
  const second = range[2].length === 2 ? (short < first ? short + 100 : short) : Number(range[2]);
  const [from, to] = first <= second ? [first, second] : [second, first];
  return { year: to, yearFrom: from === to ? null : from };
}

/** As shown: "2024" or "2022–2024". */
export function yearsLabel(years: { year: number | null; yearFrom?: number | null }) {
  if (years.year === null) return "";
  return years.yearFrom ? `${years.yearFrom}–${years.year}` : String(years.year);
}

/** As typed in a form's Year field: "2024" or "2022-2024". */
export function yearsText(years: { year: number | null; yearFrom?: number | null }) {
  return yearsLabel(years).replace("–", "-");
}
