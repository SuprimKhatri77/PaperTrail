/*
 * The editor's text format, kept to what a student can type or paste:
 * - one line is one paragraph;
 * - a line starting with "- ", "• " (or Word's pasted bullet) is a bullet;
 * - a line starting with "1. ", "2) ", "i. " or "a. " is a numbered item,
 *   printed with the student's own marker;
 * - indenting a list line (a tab or two spaces) puts it inside the item
 *   above it, as a sub-list; an indented line without a marker continues
 *   the item above it as its own paragraph;
 * - **bold** and *italic* inside a line.
 * The rich editor (rich.ts) reads and writes this same format, so drafts,
 * the preview and the Word file don't depend on the editor.
 */

export type Run = { text: string; bold: boolean; italic: boolean };
export type ListItem = {
  /** The student's marker ("1.", "ii)", "a."); null for a bullet. */
  marker: string | null;
  runs: Run[];
  /** Paragraphs and sub-lists inside the item, after its first line. */
  children: Paragraph[];
};

export type Paragraph =
  { kind: "paragraph"; runs: Run[] } | { kind: "bullets"; items: ListItem[] } | { kind: "numbered"; items: ListItem[] };

// "- ", "* ", "• ", "● ", "▪ ", "◦ ", "– ", Word's Symbol bullet (U+F0B7) and "o<tab>" from a pasted sub-list.
const bulletPattern = /^\s*(?:[-*•●▪◦–]\s+|[•●▪◦]|o\t)\s*/u;
// "1. ", "12) ", "iv. ", "a) ": a marker, then a space. "1.2 Scope" is not an item, and neither is a
// sentence that starts with an initial ("A. P. J. Abdul Kalam …", "R. Sharma et al. …"): letter markers
// are lower case only, and an item never goes on with another initial.
const numberedPattern = /^\s*((?:\d{1,3}|[ivxlc]{1,6}|[a-z])[.)])\s+(?![A-Z]\.\s)/;

/** Stands in for an escaped "\*" (a star the student typed) while the marks are read. */
const literalStar = "\uE000";

/** Text with **bold** and *italic* marks, as runs. A mark without its pair stays as typed; "\*" is a plain star. */
export function parseInline(source: string): Run[] {
  const text = source.replace(/\\\*/g, literalStar);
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
  return merge(runs).map((run) => ({ ...run, text: run.text.replaceAll(literalStar, "*") }));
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

/** A numbered list's look: "1." "ii)" "a." — the HTML type ("1", "i", "a"), the first number and what follows it. */
export type ListStyle = { type: "1" | "i" | "a"; start: number; suffix: "." | ")" };

const romanValues: [string, number][] = [
  ["m", 1000],
  ["cm", 900],
  ["d", 500],
  ["cd", 400],
  ["c", 100],
  ["xc", 90],
  ["l", 50],
  ["xl", 40],
  ["x", 10],
  ["ix", 9],
  ["v", 5],
  ["iv", 4],
  ["i", 1],
];

function toRoman(value: number) {
  let out = "";
  let rest = Math.max(1, Math.min(value, 3999));
  for (const [letters, amount] of romanValues) {
    while (rest >= amount) {
      out += letters;
      rest -= amount;
    }
  }
  return out;
}

function fromRoman(text: string) {
  let value = 0;
  let index = 0;
  for (const [letters, amount] of romanValues) {
    while (text.startsWith(letters, index)) {
      value += amount;
      index += letters.length;
    }
  }
  return index === text.length ? value : null;
}

/** "iii." → roman from 3; "c)" → letters from 3; "12." → numbers from 12. A lone i, v or x is roman. */
export function listStyleOf(marker: string): ListStyle {
  const suffix = marker.endsWith(")") ? ")" : ".";
  const body = marker.slice(0, -1);
  if (/^\d+$/.test(body)) return { type: "1", start: Number(body), suffix };
  if (body.length > 1 || /^[ivx]$/.test(body)) {
    const roman = fromRoman(body);
    if (roman) return { type: "i", start: roman, suffix };
  }
  return { type: "a", start: body.charCodeAt(0) - 96, suffix };
}

/** The marker of the item at `index` (from 0) in a list of this style. */
export function listMarker(style: ListStyle, index: number) {
  const value = style.start + index;
  const body = style.type === "1" ? String(value) : style.type === "i" ? toRoman(value) : letters(value);
  return body + style.suffix;
}

/** 1 → a, 26 → z, 27 → aa (Word's way). */
function letters(value: number) {
  const n = Math.max(1, value);
  return String.fromCharCode(96 + ((n - 1) % 26) + 1).repeat(Math.floor((n - 1) / 26) + 1);
}

/** One non-blank line of a text block, as the parser sees it. */
export type Line =
  | { kind: "text"; indent: number; text: string }
  | { kind: "bullets" | "numbered"; indent: number; marker: string | null; text: string };

/**
 * How far a line is indented, in steps of two: a tab or two spaces is one
 * level, so a stray space (common in a copy from a PDF) doesn't nest a line.
 */
function indentOf(line: string) {
  let width = 0;
  for (const char of line.match(/^[ \t\u00a0]*/)?.[0] ?? "") width += char === "\t" ? 2 : 1;
  return width - (width % 2);
}

/** A numbered marker with nothing after it yet ("2." from pressing Enter in a list). */
const emptyNumberedPattern = /^\s*((?:\d{1,3}|[ivxlc]{1,6}|[a-z])[.)])$/;

/**
 * Whether a line of text would read as a list item. The editor writes such a
 * paragraph with a "\" in front, so it stays a paragraph.
 */
export function looksLikeListLine(line: string) {
  return (
    /^\s*[-*•●▪◦–]$/u.test(line) ||
    bulletPattern.test(line) ||
    numberedPattern.test(line) ||
    emptyNumberedPattern.test(line)
  );
}

/**
 * The lines of a text block: blank ones dropped, list markers taken off.
 * A bullet with nothing after it yet (the "- " an outline starts with) is
 * kept only when `keepEmpty` is set (for the editor; printing leaves it out).
 */
export function textLines(text: string, keepEmpty = false): Line[] {
  const out: Line[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    if (!line.trim()) continue;
    const indent = indentOf(line);
    // "\1. Not a list": a paragraph that only looks like an item.
    const escaped = line.match(/^\s*\\(?=\S)/);
    if (escaped && looksLikeListLine(line.slice(escaped[0].length))) {
      out.push({ kind: "text", indent, text: line.slice(escaped[0].length).trim() });
      continue;
    }
    const emptyNumbered = line.match(emptyNumberedPattern);
    if (emptyNumbered) {
      if (keepEmpty) out.push({ kind: "numbered", indent, marker: emptyNumbered[1], text: "" });
      continue;
    }
    if (/^\s*[-*•●▪◦–]$/u.test(line)) {
      if (keepEmpty) out.push({ kind: "bullets", indent, marker: null, text: "" });
      continue;
    }
    const bullet = line.match(bulletPattern);
    if (bullet) {
      const rest = line.slice(bullet[0].length).trim();
      if (rest || keepEmpty) out.push({ kind: "bullets", indent, marker: null, text: rest });
      continue;
    }
    const numbered = line.match(numberedPattern);
    if (numbered) {
      out.push({ kind: "numbered", indent, marker: numbered[1], text: line.slice(numbered[0].length).trim() });
      continue;
    }
    out.push({ kind: "text", indent, text: line.trim() });
  }
  return out;
}

/**
 * Lines as a tree of paragraphs and (nested) lists. A list line indented
 * more than the list above it starts a sub-list in that list's last item;
 * an indented line without a marker is a paragraph inside that item. A line
 * at the left edge without a marker ends every list.
 */
export function buildTree<T>(lines: Line[], inline: (text: string) => T): TreeParagraph<T>[] {
  const root: TreeParagraph<T>[] = [];
  // Open lists, outermost first, each with the indent its items sit at.
  const open: { indent: number; list: TreeList<T> }[] = [];
  const lastItem = (entry: { list: TreeList<T> }) => entry.list.items[entry.list.items.length - 1];

  for (const [index, line] of lines.entries()) {
    if (line.kind === "text") {
      // "1. Build it:" / "To develop …" / "2. Ship it": the paragraph explains item 1, so it goes inside it, even
      // when it wasn't indented (the numbering going on after it says so).
      const host = continuedList(open, lines, index);
      if (host) {
        while (open[open.length - 1] !== host) open.pop();
        lastItem(host).children.push({ kind: "paragraph" as const, runs: inline(line.text) });
        continue;
      }
      while (open.length && open[open.length - 1].indent >= line.indent) open.pop();
      const paragraph = { kind: "paragraph" as const, runs: inline(line.text) };
      if (open.length) lastItem(open[open.length - 1]).children.push(paragraph);
      else root.push(paragraph);
      continue;
    }
    while (open.length && open[open.length - 1].indent > line.indent) open.pop();
    const top = open[open.length - 1];
    const item = { marker: line.marker, runs: inline(line.text), children: [] as TreeParagraph<T>[] };
    if (
      top &&
      top.indent === line.indent &&
      top.list.kind === line.kind &&
      followsOn(lastItem(top).marker, line.marker)
    ) {
      top.list.items.push(item);
      continue;
    }
    // A different kind of list at the same depth starts a new list beside it.
    if (top && top.indent === line.indent) open.pop();
    const parent = open[open.length - 1];
    const container = parent ? lastItem(parent).children : root;
    const list: TreeList<T> = { kind: line.kind, items: [item] };
    container.push(list);
    open.push({ indent: line.indent, list });
  }
  return root;
}

/**
 * Whether `marker` goes on from `previous`: the same style, counting up ("b."
 * after "a.", "3." after "1." when an empty "2." was left out). Bullets always
 * do. Markers that don't ("a." after "1.", an old draft's typed sub-items, a
 * count starting again) start a new list, so each prints as typed.
 */
function followsOn(previous: string | null, marker: string | null) {
  if (previous === null || marker === null) return previous === marker;
  const before = listStyleOf(previous);
  const after = listStyleOf(marker);
  return before.type === after.type && before.suffix === after.suffix && after.start > before.start;
}

/**
 * The open numbered list that the next list line goes on numbering, past the
 * text lines from `index` on, if there is one: then those lines belong to its
 * last item.
 */
function continuedList<T>(open: { indent: number; list: TreeList<T> }[], lines: Line[], index: number) {
  const next = lines.slice(index).find((line) => line.kind !== "text");
  if (next?.kind !== "numbered" || !next.marker) return null;
  for (let depth = open.length - 1; depth >= 0; depth--) {
    const entry = open[depth];
    const last = entry.list.items[entry.list.items.length - 1];
    if (entry.indent < next.indent) return null;
    if (
      entry.indent === next.indent &&
      entry.list.kind === "numbered" &&
      last.marker &&
      lines[index].indent <= entry.indent + 1
    ) {
      const style = listStyleOf(last.marker);
      return listMarker(style, 1) === next.marker ? entry : null;
    }
  }
  return null;
}

type TreeList<T> = {
  kind: "bullets" | "numbered";
  items: { marker: string | null; runs: T; children: TreeParagraph<T>[] }[];
};
type TreeParagraph<T> = { kind: "paragraph"; runs: T } | TreeList<T>;

/** A text block as paragraphs and (nested) lists. Blank lines only separate. */
export function parseText(text: string): Paragraph[] {
  return buildTree(textLines(text), parseInline);
}

/** References, one per non-empty line, with any "[1]" or "1." the student typed taken off. */
export function parseReferences(text: string): Run[][] {
  return text
    .split(/\r?\n/)
    .map((line) =>
      clean(line)
        .trim()
        .replace(/^\[\d+\]\s*|^\d+[.)]\s+/, ""),
    )
    .filter(Boolean)
    .map(parseInline);
}

/**
 * Joins lines that a copy from a PDF broke mid-sentence. A line that doesn't
 * end a sentence runs on into the next when that one starts in lower case,
 * or when the line is as wide as the text's full lines (the page broke it,
 * even before a capital: "the staff of" / "Sample College"). A short line
 * without a full stop is a heading or a paragraph's end and stays. List
 * items and blank lines are left alone.
 */
export function joinBrokenLines(text: string): string {
  const lines = text.split(/\r?\n/).map(clean);
  const full = fullLineWidth(lines);
  const out: string[] = [];
  for (const line of lines) {
    const previous = out.at(-1);
    const isItem = bulletPattern.test(line) || numberedPattern.test(line);
    // The width rule only joins onto paragraphs: a list item without a full stop is often complete as it is.
    const wide =
      previous !== undefined &&
      previous.trim().length >= full &&
      !bulletPattern.test(previous) &&
      !numberedPattern.test(previous);
    const runsOn = /^\s*[a-z(]/.test(line) || wide;
    if (previous && previous.trim() && line.trim() && !/[.!?:;]["”')\]]?$/.test(previous) && runsOn && !isItem) {
      out[out.length - 1] = previous.replace(/-$/, "") + (previous.endsWith("-") ? "" : " ") + line.trim();
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

/**
 * The width a line has when the page broke it, if the lines look like a
 * PDF's: at least four, about half of them within a few characters of the
 * same printed width (50–130 characters). Otherwise none (Infinity).
 */
function fullLineWidth(lines: string[]) {
  const lengths = lines
    .map((line) => line.trim().length)
    .filter(Boolean)
    .sort((a, b) => a - b);
  if (lengths.length < 4) return Infinity;
  const typical = lengths[Math.floor(lengths.length * 0.75)];
  if (typical < 50 || typical > 130) return Infinity;
  const near = lengths.filter((length) => length >= typical * 0.85 && length <= typical * 1.1).length;
  return near >= lengths.length * 0.5 ? typical * 0.85 : Infinity;
}

/**
 * Bolds what approved documents print in bold: the words before a colon
 * that start a line or list item ("Usability: Clean, …", "F1. Login: …")
 * and short lines that head what follows ("Hardware Requirements"). Lines
 * that already have bold in them are left alone.
 */
export function boldLeadIns(text: string): string {
  const lines = text.split(/\r?\n/);
  return lines
    .map((line, index) => {
      const [, prefix, body] = line.match(/^(\s*(?:[-*•●▪◦–]\s+|(?:\d{1,3}|[ivxlc]{1,6}|[a-z])[.)]\s+)?)(.*)$/u) ?? [
        "",
        "",
        line,
      ];
      if (!body.trim() || body.includes("**")) return line;
      const lead = body.match(/^([^:*\[\]]{2,60}?:)(\s|$)/);
      // A lead is a few words: up to six, not counting "&" or a code like "F1.".
      const words = (lead?.[1].slice(0, -1).trim().split(/\s+/) ?? []).filter(
        (word) => /\w/.test(word) && !/^[A-Z]{0,2}\d+\.?$/.test(word),
      );
      if (lead && words.length <= 6 && !/https?$/i.test(lead[1].slice(0, -1))) {
        return `${prefix}**${lead[1]}**${body.slice(lead[1].length)}`;
      }
      // A short line with more after it and no full stop: a heading for the lines below.
      const next = lines.slice(index + 1).find((rest) => rest.trim());
      if (!prefix.trim() && next && body.trim().split(/\s+/).length <= 5 && !/[.,;!?]$/.test(body.trim()))
        return `${prefix}**${body.trim()}**`;
      return line;
    })
    .join("\n");
}
