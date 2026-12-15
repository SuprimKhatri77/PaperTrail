/*
 * The editor's text format, kept to what a student can type or paste:
 * - one line is one paragraph;
 * - a line starting with "- ", "• " (or Word's pasted bullet) is a bullet;
 * - a line starting with "1. ", "2) ", "i. " or "a. " is a numbered item,
 *   printed with the student's own marker;
 * - **bold** and *italic* inside a line.
 */

export type Run = { text: string; bold: boolean; italic: boolean };
export type NumberedItem = { marker: string; runs: Run[] };

export type Paragraph =
  | { kind: "paragraph"; runs: Run[] }
  | { kind: "bullets"; items: Run[][] }
  | { kind: "numbered"; items: NumberedItem[] };

// "- ", "* ", "• ", "● ", "▪ ", "◦ ", "– ", Word's Symbol bullet (U+F0B7) and "o<tab>" from a pasted sub-list.
const bulletPattern = /^\s*(?:[-*•●▪◦–]\s+|[•●▪◦]|o\t)\s*/u;
// "1. ", "12) ", "iv. ", "a) ": a marker, then a space. "1.2 Scope" is not an item, and neither is a
// sentence that starts with an initial ("A. P. J. Abdul Kalam …", "R. Sharma et al. …"): letter markers
// are lower case only, and an item never goes on with another initial.
const numberedPattern = /^\s*((?:\d{1,3}|[ivxlc]{1,6}|[a-z])[.)])\s+(?![A-Z]\.\s)/;

/** Text with **bold** and *italic* marks, as runs. A mark without its pair stays as typed. */
export function parseInline(text: string): Run[] {
  const runs: Run[] = [];
  // ***both***, **bold**, *italic* (tried in that order).
  const pattern = /\*\*\*(?=\S)([^*]+?)\*\*\*|\*\*(?=\S)([^*]+?)\*\*|\*(?=[^*\s])([^*]+?)\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) runs.push({ text: text.slice(last, index), bold: false, italic: false });
    if (match[1] !== undefined) runs.push({ text: match[1], bold: true, italic: true });
    else if (match[2] !== undefined) runs.push({ text: match[2], bold: true, italic: false });
    else runs.push({ text: match[3], bold: false, italic: true });
    last = index + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), bold: false, italic: false });
  return merge(runs);
}

function merge(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const previous = out.at(-1);
    if (previous && previous.bold === run.bold && previous.italic === run.italic) previous.text += run.text;
    else out.push({ ...run });
  }
  return out;
}

/** Plain text of runs, without marks (for the table of contents, checks). */
export function plainText(text: string) {
  return parseInline(text)
    .map((run) => run.text)
    .join("");
}

function clean(line: string) {
  return line.replace(/ /g, " ").replace(/\s+$/, "");
}

/** A text block as paragraphs and lists. Blank lines only separate. */
export function parseText(text: string): Paragraph[] {
  const out: Paragraph[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    // Blank, or a bullet with nothing after it yet (the "- " an outline starts with).
    if (!line.trim() || /^\s*[-*•●▪◦–]$/u.test(line)) continue;
    const previous = out.at(-1);
    const bullet = line.match(bulletPattern);
    if (bullet) {
      const runs = parseInline(line.slice(bullet[0].length).trim());
      if (runs.length === 0) continue;
      if (previous?.kind === "bullets") previous.items.push(runs);
      else out.push({ kind: "bullets", items: [runs] });
      continue;
    }
    const numbered = line.match(numberedPattern);
    if (numbered) {
      const item = { marker: numbered[1], runs: parseInline(line.slice(numbered[0].length).trim()) };
      if (previous?.kind === "numbered") previous.items.push(item);
      else out.push({ kind: "numbered", items: [item] });
      continue;
    }
    out.push({ kind: "paragraph", runs: parseInline(line.trim()) });
  }
  return out;
}

/** References, one per non-empty line, with any "[1]" or "1." the student typed taken off. */
export function parseReferences(text: string): Run[][] {
  return text
    .split(/\r?\n/)
    .map((line) => clean(line).trim().replace(/^\[\d+\]\s*|^\d+[.)]\s+/, ""))
    .filter(Boolean)
    .map(parseInline);
}

/**
 * Joins lines that a copy from a PDF broke mid-sentence: a line that doesn't
 * end a sentence is joined to the next when that one starts in lower case.
 * List items and blank lines are left alone.
 */
export function joinBrokenLines(text: string): string {
  const lines = text.split(/\r?\n/).map(clean);
  const out: string[] = [];
  for (const line of lines) {
    const previous = out.at(-1);
    const startsLower = /^\s*[a-z(]/.test(line);
    const isItem = bulletPattern.test(line) || numberedPattern.test(line);
    if (previous && previous.trim() && !/[.!?:;]["”')\]]?$/.test(previous) && startsLower && !isItem) {
      out[out.length - 1] = previous.replace(/-$/, "") + (previous.endsWith("-") ? "" : " ") + line.trim();
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

/** Wraps the selected part of a text in a mark ("**" or "*"), or takes it off when it's already there. */
export function toggleMark(text: string, start: number, end: number, mark: "**" | "*") {
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);
  // Inside ***both***, each mark comes off on its own: "*" leaves **bold**, "**" leaves *italic*.
  const both = before.endsWith("***") && after.startsWith("***");
  const single = !(mark === "*" && (before.endsWith("**") || after.startsWith("**")));
  if (before.endsWith(mark) && after.startsWith(mark) && (both || single)) {
    return {
      text: before.slice(0, -mark.length) + selected + after.slice(mark.length),
      start: start - mark.length,
      end: end - mark.length,
    };
  }
  // Keep the spaces a double-click selects outside the mark, or it wouldn't parse.
  const lead = selected.match(/^\s*/)?.[0] ?? "";
  const trail = selected.match(/\s*$/)?.[0] ?? "";
  const core = selected.slice(lead.length, selected.length - trail.length);
  if (!core) return { text, start, end };
  return {
    text: before + lead + mark + core + mark + trail + after,
    start: start + lead.length + mark.length,
    end: start + lead.length + mark.length + core.length,
  };
}
