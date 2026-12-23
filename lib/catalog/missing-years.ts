/*
 * Which exam years a subject's question papers are missing, so students can
 * ask for them ("Request this paper").
 *
 * - A paper covers its year, or every year of its range (2022–2024).
 * - The newest year expected is last year: this year's exams may not have
 *   been held yet. A paper from this year still counts as covered.
 * - Missing: every year from the subject's first paper up to last year that
 *   no paper covers, looking back at most `span` years (a subject whose
 *   oldest paper is from 1998 shouldn't list 25 gaps).
 * - With no papers at all, the last `recent` years (there's no first year to
 *   start from, and older papers are asked for less).
 *
 * Newest first, like the papers list.
 */

export type PaperYears = { year: number | null; yearFrom?: number | null };

export const missingYearsRule = { span: 10, recent: 3 } as const;

export function coveredYears(papers: PaperYears[]) {
  const covered = new Set<number>();
  for (const paper of papers) {
    if (paper.year == null) continue;
    const from = paper.yearFrom != null && paper.yearFrom < paper.year ? paper.yearFrom : paper.year;
    for (let year = from; year <= paper.year; year++) covered.add(year);
  }
  return covered;
}

export function missingPaperYears(
  papers: PaperYears[],
  thisYear: number,
  { span, recent }: { span: number; recent: number } = missingYearsRule,
): number[] {
  const lastExpected = thisYear - 1;
  const covered = coveredYears(papers);
  if (covered.size === 0) return Array.from({ length: recent }, (_, index) => lastExpected - index);

  const first = Math.min(...covered);
  const start = Math.max(first, lastExpected - span + 1);
  const missing: number[] = [];
  for (let year = lastExpected; year >= start; year--) if (!covered.has(year)) missing.push(year);
  return missing;
}
