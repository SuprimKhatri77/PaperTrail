import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import {
  agentDiagramExamples,
  type AgentDiagramKind,
  agentDiagramNotes,
  agentDiagramOf,
  isStarterUseCase,
  readDiagram,
} from "./agent-diagrams";
import {
  type Block,
  type CanvasDrawing,
  type Diagram,
  type FigureBlock,
  type ProjectDoc,
  reportLike,
  type Section,
} from "./model";
import { sectionIdOfBlock } from "./edit";
import { type NumberedSection, numberDoc } from "./numbering";
import { universityOf } from "./universities";

/*
 * Writing with the student's own AI agent (ChatGPT, Claude, Gemini): a prompt
 * built from the open draft's outline, which the student pastes into the
 * agent with their project's topic; the agent replies with every part in one
 * code block, each under a "@@ <number> <title>" line; pasted back, the reply
 * is matched to the draft's parts and fills them.
 *
 * Tagged parts rather than JSON: long prose breaks JSON (a quote left in,
 * a reply cut off), while a cut-off reply here still fills what came, and
 * the rest comes after "continue". The body is the editor's own text format
 * (markup.ts), which is what agents write anyway: "- " bullets, "1." items,
 * **bold**. The prompt holds no personal data: no names, college or roll
 * numbers, only the format and the outline.
 */

export type PartKind = "title" | "abstract" | "acknowledgement" | "abbreviations" | "text" | "table" | "diagram";

/** Something the agent writes and the reply fills. */
export type Part = {
  /** Unique: the kind for the front parts, else the block's id. */
  key: string;
  kind: PartKind;
  /** What heads it in the reply, after "@@ ": "title", "2.1 Functional Requirements", "Table 6.1 Budget", "Figure 7.1 ER Diagram". */
  marker: string;
  /** What to write, for the prompt. */
  hint: string;
  /** For a section's text: its number ("2.1"; "" unnumbered) and plain title, to find it by. */
  number?: string;
  title?: string;
  /** For a table or a figure: its label's number ("6.1") and caption; a table's header row it keeps. */
  header?: string[];
  /** For a figure: the diagram the agent writes for it. */
  diagram?: AgentDiagramKind;
};

/** A line of the outline in the prompt: a part to write, or a heading for context that gets nothing. */
type OutlineLine = { marker: string; note: string; part?: Part };

const plain = (text: string) => text.replace(/\*+/g, "").replace(/\s+/g, " ").trim();

/** The outline, in reading order: the front parts, then each heading with its text and tables. */
function outline(doc: ProjectDoc): OutlineLine[] {
  const lines: OutlineLine[] = [];
  const front = (kind: PartKind, hint: string) => lines.push({ marker: kind, note: hint, part: frontPart(kind, hint) });
  front("title", "The project's title, in title case, on one line.");
  // A proposal whose guidelines don't ask for an abstract gets none: writing one would add its page.
  if (reportLike(doc.kind) || universityOf(doc.details).layout.proposalAbstract === "always") {
    front(
      "abstract",
      "One paragraph of 150 to 250 words: the problem, what the system does, how it is built, and the outcome.",
    );
  }
  if (doc.kind === "internship") {
    front(
      "acknowledgement",
      "Four or five short paragraphs: general thanks; the organization's head and your mentor for the opportunity; the college supervisor for guiding the report; colleagues and the team; closing thanks. Use [Mentor's name], [Supervisor's name], [Organization] and [College name] as placeholders.",
    );
    front(
      "abbreviations",
      "One per line, as 'API: Application Programming Interface'. Only the ones your text uses, A to Z.",
    );
  }
  if (doc.kind === "report") {
    front(
      "acknowledgement",
      "Two or three short paragraphs thanking the supervisor, the Head of Department, the college and family and friends. Use [Supervisor's name], [Head of Department's name] and [College name] as placeholders.",
    );
    front(
      "abbreviations",
      "One per line, as 'API: Application Programming Interface'. Only the ones your text uses, A to Z.",
    );
  }
  const { sections, captions } = numberDoc(doc);
  const walk = (list: NumberedSection[]) => {
    for (const section of list) {
      lines.push(...sectionLines(section, captions));
      walk(section.children);
    }
  };
  walk(sections);
  return lines;
}

function frontPart(kind: PartKind, hint: string): Part {
  return { key: kind, kind, marker: kind, hint };
}

function sectionLines(section: NumberedSection, captions: Map<string, string>): OutlineLine[] {
  const title = plain(section.title) || "Untitled section";
  const heading = section.number ? `${section.number} ${title}` : title;
  // A bibliography is a list of sources, like the references: the student's own.
  const text = /^bibliography$/i.test(title) ? undefined : section.blocks.find((block) => block.type === "text");
  const hint = (section.hint ?? "").trim();
  const lines: OutlineLine[] = [];
  if (text) {
    const lead =
      section.children.length > 0 && !/lead-in/i.test(hint)
        ? " A short lead-in of one or two sentences: the parts below hold the rest."
        : "";
    const note = `${hint}${lead}`.trim();
    lines.push({
      marker: heading,
      note,
      part: { key: text.id, kind: "text", marker: heading, hint: note, number: section.number, title },
    });
  } else {
    lines.push({ marker: heading, note: skipReason(section.blocks, title) });
  }
  for (const block of section.blocks) {
    if (block.type === "figure") {
      const diagram = agentDiagramOf(block);
      if (!diagram) continue;
      const label = captions.get(block.id) ?? "Figure";
      const caption = plain(block.caption);
      const marker = `${label} ${caption}`.trim();
      const note = agentDiagramNotes[diagram];
      lines.push({
        marker,
        note,
        part: {
          key: block.id,
          kind: "diagram",
          marker,
          hint: note,
          number: label.replace(/^Figure\s+/, ""),
          title: caption,
          diagram,
        },
      });
      continue;
    }
    if (block.type !== "table") continue;
    const label = captions.get(block.id) ?? "Table";
    const caption = plain(block.caption);
    const marker = `${label} ${caption}`.trim();
    const header = block.rows[0] ?? [];
    const total = costColumn(header) >= 0 ? ', then a last row "Total" with the sum of the costs' : "";
    const note = `A table with these columns, in this order: ${header.map((cell) => plain(cell) || "(no name)").join(" | ")}. 3 to 8 rows${total}.`;
    lines.push({
      marker,
      note,
      part: {
        key: block.id,
        kind: "table",
        marker,
        hint: note,
        number: label.replace(/^Table\s+/, ""),
        title: caption,
        header,
      },
    });
  }
  return lines;
}

function skipReason(blocks: Block[], title: string) {
  if (blocks.some((block) => block.type === "references") || /^bibliography$/i.test(title))
    return "The student adds their real sources here.";
  if (blocks.some((block) => block.type === "supervisorLog")) return "The student's log of meetings.";
  if (blocks.some((block) => block.type === "weekLog")) return "The student's own log of the week.";
  if (blocks.some((block) => block.type === "figure" && agentDiagramOf(block))) return "Only its diagram below.";
  if (blocks.some((block) => block.type === "figure")) return "A figure the student draws or adds.";
  if (blocks.some((block) => block.type === "table")) return "Only its table below.";
  return "Its sub-parts below hold the writing.";
}

/** The parts the reply can fill, in the outline's order. */
export function agentParts(doc: ProjectDoc): Part[] {
  return outline(doc).flatMap((line) => (line.part ? [line.part] : []));
}

/** The prompt for the student's agent. */
export function agentPrompt(doc: ProjectDoc): string {
  const university = universityOf(doc.details);
  const kind = doc.kind;
  const tense =
    kind === "proposal"
      ? 'It is a proposal: the system isn\'t built yet, so describe it in the future tense ("the system will …").'
      : kind === "internship"
        ? "It is an internship report: the internship is over, so describe the organization in the present tense and the work you did there in the past tense, in the first person (I)."
        : "It is the final report: the system is built, so describe the work done in the past tense and the system in the present tense.";
  // A heading that gets no writing is there for its number and place only: no "@@", so nothing is written under it.
  const lines = outline(doc);
  const diagrams = [...new Set(lines.flatMap((line) => (line.part?.diagram ? [line.part.diagram] : [])))];
  const diagramsRule =
    diagrams.length > 0
      ? 'The diagrams with an "@@ Figure" line are yours to write, as lines Hernehoraa draws them from (see the format rules). The other figures and the Gantt chart are drawn in Hernehoraa: don\'t write placeholders or descriptions standing in for them. The text may refer to any of them ("the use case diagram shows …"), and should agree with the diagrams you write.'
      : 'Figures, diagrams and the Gantt chart are drawn in Hernehoraa: don\'t write placeholders or descriptions standing in for them. The text may refer to them ("the use case diagram shows …").';
  // One example per kind of diagram the outline has, about another project, so it isn't copied.
  const diagramFormat =
    diagrams.length > 0
      ? `\n- A diagram: under its "@@ Figure …" line, one item per line, each starting with its word and a colon as its note in the outline shows, and nothing else: no bullets, no Mermaid or other diagram code, no description. Use the same names for the same things in every diagram and in the text. For example, for a library system:\n${diagrams
          .map((kind) => `\n${diagramNames[kind]}:\n${agentDiagramExamples[kind]}`)
          .join("\n")}\n`
      : "";
  const outlineText = lines
    .map((line) =>
      line.part
        ? `@@ ${line.marker}${line.note ? `\n   (${line.note})` : ""}`
        : `   ${line.marker} (no text: ${line.note})`,
    )
    .join("\n");
  return `You are helping a student write the ${kind} for their ${university.name} ${university.programme} project. They will tell you about their project below. If they haven't yet, ask them what the project is (its topic, who uses it, what it does, and the technology if they know it), and wait for the answer before writing.

Then write the whole ${kind}, every part in the outline below, for their project. The student pastes your reply into Hernehoraa, which reads it by the format rules and lays it out in the university's format, so keep to those rules exactly.

## How to write it
- Formal academic English, in the third person ("the system", "this project"); no "I" or "we" outside the acknowledgement.
- ${tense}
- Make it about this project: its users, its features, its data, its technology. No filler that would fit any project.
- Write the way a careful student writes, not the way a chatbot does: plain, specific words, and sentences of different lengths. None of the stock phrases ("in today's fast-paced world", "delve", "seamless", "robust", "leverage", "plays a crucial role", "a testament to"), no paragraph opening with "Moreover", "Furthermore" or "Additionally", and no strings of three adjectives. Don't use em dashes (—): a comma, a colon or a new sentence does it.
- Placeholders in square brackets only for facts from outside the project that you can't know: survey results, the people's names, the college, e.g. [number of users surveyed]. Decide what is the project's own to decide (response times, how many weeks a phase takes, how many test users) and write sensible values. Costs in a budget are realistic estimates in NPR.
- Don't ask for the students', supervisor's or college's names: the student fills those in Hernehoraa.
- No citations and no references: the student adds real sources in Hernehoraa. Don't write [1] or (Author, Year) in the text. Name an existing system only when it is well known and you are sure it exists; otherwise describe it by its kind.
- ${diagramsRule}
- Each part: one to three paragraphs (about 80 to 250 words), unless its note says otherwise. Bullets where the note asks for them.

## Format rules
- Reply with one code block (\`\`\`text … \`\`\`) holding the whole ${kind}, and nothing else after it.
- Start each part on its own line with "@@ ", then its number and title exactly as in the outline, e.g. "@@ ${exampleMarker(doc)}". Keep the outline's order and write every part that starts with "@@" in the outline; the lines without it are only there to show where things are.
- Under that line, the part's text: one paragraph per line, with a blank line between paragraphs.
- A bullet line starts with "- ". A numbered line starts with "1. ", "2. ", … You may use **bold** and *italic*. Nothing else: no "#" headings, no sub-headings of your own, no code blocks, no \`inline code\` (codes, IDs and file names as plain text), no horizontal rules.
- A table: under its "@@ Table …" line, one row per line with " | " between the cells, the header row first, with the columns given (name placeholder columns such as "System A" after real systems).${diagramFormat}
- If you can't fit everything in one reply, stop at the end of a part and write "@@ continue" as the last line. When the student says "continue", write the parts after it in a new code block, in the same format.

## Outline
${outlineText}

## The student's project
`;
}

const diagramNames: Record<AgentDiagramKind, string> = {
  entityRelationship: "An ER diagram",
  dataFlow: "A context diagram",
  class: "A class diagram",
  useCase: "A use case diagram",
};

function exampleMarker(doc: ProjectDoc) {
  return agentParts(doc).find((part) => part.kind === "text" && part.number?.includes("."))?.marker ?? "1.1 Background";
}

/** A part of the reply: its "@@" line (without "@@") and the lines under it. */
export type ReplyPart = { marker: string; body: string };

const markerLine = /^[\s>#*_]*@@\s*(.*?)[\s*_#]*$/;

/**
 * The parts of a pasted reply. Only what's inside code blocks counts when it has any (the agent's chat around them
 * doesn't), and a code block cut off before its closing fence still counts. Several replies pasted one under the
 * other are read in turn.
 */
export function parseReply(reply: string): ReplyPart[] {
  const text = reply.replace(/\r\n?/g, "\n");
  const fenced = [...text.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm)].map(
    (match) => match[2],
  );
  const source = fenced.some((block) => markerLine.test(block.split("\n").find((line) => line.trim()) ?? ""))
    ? fenced.join("\n")
    : text;
  const parts: ReplyPart[] = [];
  let current: { marker: string; lines: string[] } | null = null;
  for (const line of source.split("\n")) {
    const marker = markerLine.exec(line);
    if (marker) {
      if (current) parts.push({ marker: current.marker, body: bodyOf(current.lines) });
      current = { marker: marker[1].trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) parts.push({ marker: current.marker, body: bodyOf(current.lines) });
  return parts;
}

/** A part's lines, without the blank ones around them. */
function bodyOf(lines: string[]) {
  return lines
    .join("\n")
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
}

/** What a diagram part puts in its figure: the diagram, and for one drawn only on the canvas, its drawing. */
export type FigureValue = { diagram?: Diagram; canvas?: CanvasDrawing };

export type FillValue = string | string[][] | FigureValue;

/** What one part of the reply puts where. */
export type Fill = {
  part: Part;
  value: FillValue;
  /** What's there now. */
  current: FillValue;
  /** "new": nothing there yet; "replaces": the student's own text would go; "same": no change. */
  state: "new" | "replaces" | "same";
  /**
   * A diagram drawn only on the canvas, as its shapes: the browser draws them (drawnFills, in the editor) into the
   * value's `canvas` before the fill goes in. A fill still holding them puts nothing in.
   */
  skeleton?: ExcalidrawElementSkeleton[];
  /** A diagram's size, for the student: "5 entities, 4 relationships". */
  about?: string;
};

/** A fill's text, for counting its [placeholders]: a diagram has none. */
export const fillText = (value: FillValue) =>
  typeof value === "string" ? value : Array.isArray(value) ? value.flat().join("\n") : "";

/** Whether a fill is a value of a figure's. */
export const isFigureValue = (value: FillValue): value is FigureValue =>
  typeof value === "object" && !Array.isArray(value);

export type Matched = {
  fills: Fill[];
  /** The reply's parts that match nothing in the draft, by their "@@" line. */
  unplaced: string[];
  /** The draft's parts the reply has nothing for (yet: after "continue", perhaps). */
  missing: Part[];
};

const words = (text: string) =>
  plain(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((word) => word && !["and", "of", "the", "a", "an", "for", "to", "in"].includes(word));

/** How alike two titles are: the share of their words they have in common, out of the longer one's. */
function likeness(a: string, b: string) {
  const left = words(a);
  const right = new Set(words(b));
  if (left.length === 0 || right.size === 0) return 0;
  const shared = left.filter((word) => right.has(word) || right.has(word.replace(/s$/, "")) || right.has(`${word}s`));
  return shared.length / Math.max(left.length, right.size);
}

/** The draft's part for a reply's "@@" line, or null. */
function findPart(marker: string, parts: Part[]): Part | null | "ignore" {
  const line = plain(marker).replace(/^[[(]|[\])]$/g, "");
  const lower = line.toLowerCase();
  if (/^(continue|end|done)\b/.test(lower)) return "ignore";
  for (const kind of ["title", "abstract", "acknowledgement", "abbreviations"] as const) {
    const pattern =
      kind === "acknowledgement"
        ? /^acknowledge?ments?\b/
        : kind === "abbreviations"
          ? /^(list of )?abbreviations?\b/
          : new RegExp(`^${kind}\\b`);
    if (pattern.test(lower)) return parts.find((part) => part.kind === kind) ?? null;
  }
  const tables = parts.filter((part) => part.kind === "table");
  const texts = parts.filter((part) => part.kind === "text");
  const figures = parts.filter((part) => part.kind === "diagram");
  const figure = /^fig(?:ure)?\.?\s+([a-z]?\d+(?:\.\d+)*)[.:]?\s*(.*)$/i.exec(line);
  if (figure) {
    return (
      figures.find((part) => part.number === figure[1]) ??
      figures.find((part) => likeness(figure[2], part.title ?? "") >= 0.6) ??
      null
    );
  }
  const table = /^table\s+([a-z]?\d+(?:\.\d+)*)[.:]?\s*(.*)$/i.exec(line);
  if (table) {
    return (
      tables.find((part) => part.number === table[1]) ??
      tables.find((part) => likeness(table[2], part.title ?? "") >= 0.6) ??
      null
    );
  }
  const numbered = /^(?:chapter\s+)?(\d+(?:\.\d+)*)\.?:?\s*(.*)$/i.exec(line);
  const title = numbered ? numbered[2] : line;
  const byTitle = (pool: Part[]) =>
    pool
      .map((part) => ({ part, score: likeness(title, part.title ?? "") }))
      .filter((each) => each.score >= 0.6)
      .sort((a, b) => b.score - a.score)[0]?.part;
  if (numbered) {
    const byNumber = texts.find((part) => part.number === numbered[1]);
    if (byNumber && (!title || likeness(title, byNumber.title ?? "") >= 0.5)) return byNumber;
    // Numbered differently from the outline: the title knows better, and failing that, the number.
    return byTitle(texts) ?? byNumber ?? null;
  }
  return byTitle(texts) ?? null;
}

/** Inline code (`x`): the pages have no code font, so its backticks would print as they are. */
const unticked = (text: string) => text.replace(/`([^`\n]+)`/g, "$1");

/** Which column of a table holds costs (a budget's "Cost (NPR)"), or -1. */
function costColumn(header: string[]) {
  return header.findIndex((cell) => /\b(cost|amount|price)\b/i.test(plain(cell)));
}

/** A part's body as the editor's text: blank lines out, a "#" heading made bold, rules dropped, no inline code. */
function textValue(body: string) {
  return body
    .split("\n")
    .map((line) => unticked(line).replace(/\s+$/, ""))
    .filter((line) => line.trim() && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(line))
    .map((line) => {
      const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
      return heading ? `**${plain(heading[1])}**` : line;
    })
    .join("\n")
    .trim();
}

/**
 * A table's rows from " | " lines. The first row is its header, as the prompt asks: the agent's when it has the
 * draft's number of columns (it may name a comparison's "System A" after a real one), else the draft's own. Rows are
 * fitted to that many columns, extra cells joined into the last.
 */
function tableValue(body: string, header: string[]): string[][] | null {
  const rows = body
    .split("\n")
    .filter((line) => line.includes("|") && !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line))
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => unticked(cell).trim()),
    );
  const columns = Math.max(header.length, 1);
  const [head, ...cells] = rows;
  if (!head || cells.length === 0) return null;
  const fitted = cells.map((row) =>
    row.length > columns
      ? [...row.slice(0, columns - 1), row.slice(columns - 1).join(", ")]
      : [...row, ...Array.from({ length: columns - row.length }, () => "")],
  );
  return [head.length === columns ? head.map(plain) : [...header], ...withTotal(fitted, costColumn(header))];
}

/**
 * A cost table's "Total" row, added up again: agents get sums wrong. Left as the agent wrote it when a cost above it
 * isn't a plain number (e.g. "Free" or "5,000 per month").
 */
function withTotal(rows: string[][], column: number) {
  const last = rows.at(-1);
  if (column < 0 || !last || !/^\**total\b/i.test(last[0] ?? "")) return rows;
  const costs = rows.slice(0, -1).map((row) => {
    const cost = (row[column] ?? "")
      .replace(/^\s*(?:NPR|Rs\.?|रु\.?)\s*/i, "")
      .replace(/,/g, "")
      .trim();
    return /^\d+(?:\.\d+)?$/.test(cost) ? Number(cost) : Number.NaN;
  });
  if (costs.length === 0 || costs.some(Number.isNaN)) return rows;
  const sum = costs.reduce((a, b) => a + b, 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return [...rows.slice(0, -1), last.map((cell, index) => (index === column ? sum : cell))];
}

function currentOf(doc: ProjectDoc, part: Part): FillValue {
  if (part.kind === "title") return doc.details.title;
  if (part.kind === "abstract" || part.kind === "acknowledgement" || part.kind === "abbreviations")
    return doc[part.kind];
  const block = findBlock(doc.sections, part.key);
  if (!block) return "";
  if (block.type === "figure") return figureValue(block);
  return block.type === "table" ? block.rows : "text" in block ? block.text : "";
}

/** A figure's diagram and drawing, as a fill puts them in (without the keys it doesn't have). */
const figureValue = (block: FigureBlock): FigureValue => ({
  ...(block.diagram ? { diagram: block.diagram } : {}),
  ...(block.canvas ? { canvas: block.canvas } : {}),
});

/**
 * Whether a figure has nothing of the student's yet: no picture, no drawing, and no diagram but the use case lists
 * a new figure starts with.
 */
const figureEmpty = (block: FigureBlock) =>
  !block.imageId &&
  !block.canvas &&
  (!block.diagram || block.diagram.kind !== "useCase" || isStarterUseCase(block.diagram));

/** Whether a part has nothing written in it yet. */
function partEmpty(doc: ProjectDoc, part: Part) {
  if (part.kind === "diagram") {
    const block = findBlock(doc.sections, part.key);
    return block?.type === "figure" ? figureEmpty(block) : true;
  }
  return isEmpty(currentOf(doc, part));
}

function findBlock(sections: Section[], id: string): Block | null {
  for (const section of sections) {
    const block = section.blocks.find((each) => each.id === id) ?? findBlock(section.children, id);
    if (block) return block;
  }
  return null;
}

const isEmpty = (value: FillValue) =>
  typeof value === "string"
    ? value.replace(/^\s*-\s*$/gm, "").trim() === ""
    : Array.isArray(value)
      ? value.slice(1).every((row) => row.every((cell) => !cell.trim()))
      : !value.diagram && !value.canvas;

/** A pasted reply matched to the draft's parts. A part written twice (a "continue" that went back) takes the later. */
export function matchReply(doc: ProjectDoc, reply: string): Matched {
  const parts = agentParts(doc);
  const fills = new Map<string, Fill>();
  const unplaced: string[] = [];
  for (const { marker, body } of parseReply(reply)) {
    const part = findPart(marker, parts);
    if (part === "ignore") continue;
    if (!part) {
      if (body.trim()) unplaced.push(marker);
      continue;
    }
    if (part.kind === "diagram") {
      const read = readDiagram(part.diagram!, body, doc.details.title);
      if (!read) {
        if (body.trim()) unplaced.push(marker);
        continue;
      }
      const current = currentOf(doc, part);
      const state = partEmpty(doc, part) ? "new" : "replaces";
      fills.delete(part.key);
      fills.set(
        part.key,
        read.kind === "useCase"
          ? { part, value: { diagram: read.diagram }, current, state, about: read.about }
          : {
              part,
              value: { diagram: { kind: read.kind } },
              current,
              state,
              skeleton: read.skeleton,
              about: read.about,
            },
      );
      continue;
    }
    const value =
      part.kind === "table"
        ? tableValue(body, part.header ?? [])
        : part.kind === "title"
          ? plain(textValue(body).split("\n")[0] ?? "")
              .replace(/^(?:project\s+)?title\s*:\s*/i, "")
              .replace(/^["“]|["”]$/g, "")
          : textValue(body);
    if (value === null || value === "") {
      if (body.trim()) unplaced.push(marker);
      continue;
    }
    const current = currentOf(doc, part);
    const state = partEmpty(doc, part)
      ? "new"
      : JSON.stringify(current) === JSON.stringify(value)
        ? "same"
        : "replaces";
    fills.delete(part.key);
    fills.set(part.key, { part, value, current, state });
  }
  const ordered = parts.flatMap((part) => {
    const fill = fills.get(part.key);
    return fill ? [fill] : [];
  });
  return { fills: ordered, unplaced, missing: parts.filter((part) => !fills.has(part.key)) };
}

/**
 * The fills, each diagram drawn only on the canvas drawn by `draw` (in the browser, from its shapes) so it can go in.
 * One that can't be drawn is left out, and listed in `failed`.
 */
export async function drawFills(
  fills: readonly Fill[],
  draw: (skeleton: ExcalidrawElementSkeleton[]) => Promise<CanvasDrawing>,
): Promise<{ fills: Fill[]; failed: Fill[] }> {
  const drawn: Fill[] = [];
  const failed: Fill[] = [];
  for (const fill of fills) {
    const { skeleton, ...rest } = fill;
    if (!skeleton || !isFigureValue(fill.value)) {
      drawn.push(fill);
      continue;
    }
    try {
      drawn.push({ ...rest, value: { ...fill.value, canvas: await draw(skeleton) } });
    } catch (error) {
      console.error("Couldn't draw the agent's diagram", error);
      failed.push(fill);
    }
  }
  return { fills: drawn, failed };
}

/** The draft with `fills` put in. */
export function applyFills(doc: ProjectDoc, fills: readonly Fill[]): ProjectDoc {
  const blocks = new Map<string, Fill>();
  let next: ProjectDoc = { ...doc };
  for (const fill of fills) {
    const { kind } = fill.part;
    if (kind === "title") next = { ...next, details: { ...next.details, title: fill.value as string } };
    else if (kind === "abstract" || kind === "acknowledgement" || kind === "abbreviations")
      next = { ...next, [kind]: fill.value as string };
    else blocks.set(fill.part.key, fill);
  }
  if (blocks.size === 0) return next;
  const walk = (sections: Section[]): Section[] =>
    sections.map((section) => ({
      ...section,
      blocks: section.blocks.map((block) => {
        const fill = blocks.get(block.id);
        if (!fill) return block;
        if (block.type === "table") return { ...block, rows: fill.value as string[][] };
        if (block.type === "text") return { ...block, text: fill.value as string };
        if (block.type === "figure" && isFigureValue(fill.value)) {
          const { diagram, canvas } = fill.value;
          // A diagram drawn only on the canvas goes in with its drawing (drawnFills), or not at all.
          if (fill.skeleton) return block;
          return { ...block, diagram, canvas };
        }
        return block;
      }),
      children: walk(section.children),
    }));
  return { ...next, sections: walk(next.sections) };
}

/** The parts with nothing written in them yet. */
export function emptyParts(doc: ProjectDoc): Part[] {
  return agentParts(doc).filter((part) => partEmpty(doc, part));
}

/** Where a part is in the pages, as the preview's reveal and follow take it. */
export function partAnchor(doc: ProjectDoc, part: Part): string {
  if (part.kind === "title") return "cover";
  if (part.kind === "abstract" || part.kind === "acknowledgement" || part.kind === "abbreviations")
    return `f-${part.kind}`;
  const section = sectionIdOfBlock(doc.sections, part.key);
  return section ? `s-${section}` : "cover";
}

/**
 * Takes back what `fills` wrote: each part goes back to what it held before, unless the student has changed it
 * since, which stays. `kept` counts those.
 */
export function revertFills(doc: ProjectDoc, fills: readonly Fill[]): { doc: ProjectDoc; kept: number } {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const back = fills.filter((fill) => same(currentOf(doc, fill.part), fill.value));
  return {
    doc: applyFills(
      doc,
      back.map((fill) => ({ ...fill, value: fill.current, current: fill.value })),
    ),
    kept: fills.length - back.length,
  };
}

/**
 * Reads a reply as it streams in: `push` takes the next piece of text and returns the parts finished by it (a part
 * is finished when the next "@@" line starts, or at `end`), each as its own reply text for `matchReply`. `writing`
 * is the part still coming in.
 */
export function replyReader() {
  let pending = "";
  let current: { marker: string; lines: string[] } | null = null;
  const finish = (done: string[]) => {
    if (current) done.push([`@@ ${current.marker}`, ...current.lines].join("\n"));
    current = null;
  };
  const take = (line: string, done: string[]) => {
    const marker = markerLine.exec(line);
    if (marker) {
      finish(done);
      current = { marker: marker[1].trim(), lines: [] };
    } else current?.lines.push(line);
  };
  return {
    push(text: string): string[] {
      const done: string[] = [];
      const lines = (pending + text.replace(/\r\n?/g, "\n")).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) take(line, done);
      return done;
    },
    end(): string[] {
      const done: string[] = [];
      if (pending) take(pending, done);
      pending = "";
      finish(done);
      return done;
    },
    /** The part coming in now: its "@@" line and what has come of its body. */
    writing(): ReplyPart | null {
      if (!current) return null;
      // A line that may yet turn out to be the next "@@" line isn't shown as this part's.
      const tail = /^[\s>#*_]*@/.test(pending) ? [] : [pending];
      return { marker: current.marker, body: bodyOf([...current.lines, ...tail]) };
    },
  };
}
