import {
  buildTree,
  joinBrokenLines,
  type Line,
  listMarker,
  listStyleOf,
  type ListStyle,
  looksLikeListLine,
  parseInline,
  textLines,
} from "./markup";

export { listMarker, listStyleOf, type ListStyle };

/*
 * The rich editor's document (ProseMirror JSON, as Tiptap reads and writes
 * it) to and from the text format in markup.ts. Drafts keep the text
 * format, so the preview, the Word file and old drafts don't depend on the
 * editor. Pure functions, so they can be tested without a browser.
 */

export type RichMark = { type: "bold" | "italic" };
export type RichNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  text?: string;
  marks?: RichMark[];
};

function inlineNodes(text: string): RichNode[] {
  return parseInline(text).map((run) => {
    const marks: RichMark[] = [];
    if (run.bold) marks.push({ type: "bold" });
    if (run.italic) marks.push({ type: "italic" });
    return marks.length ? { type: "text", text: run.text, marks } : { type: "text", text: run.text };
  });
}

const paragraph = (content: RichNode[]): RichNode =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };

/** Lines (from textLines) as the editor's blocks. */
export function linesToNodes(lines: Line[]): RichNode[] {
  const toNodes = (tree: ReturnType<typeof buildTree<RichNode[]>>): RichNode[] =>
    joinTouchingListNodes(
      tree.map((block) => {
        if (block.kind === "paragraph") return paragraph(block.runs);
        const items = block.items.map((item) => ({
          type: "listItem",
          content: [paragraph(item.runs), ...toNodes(item.children)],
        }));
        if (block.kind === "bullets") return { type: "bulletList", content: items };
        const style = listStyleOf(block.items[0].marker ?? "1.");
        return {
          type: "orderedList",
          attrs: { start: style.start, type: style.type, suffix: style.suffix },
          content: items,
        };
      }),
    );
  return toNodes(buildTree(lines, inlineNodes));
}

const isListNode = (node: RichNode | undefined) => node?.type === "bulletList" || node?.type === "orderedList";

/**
 * Lists that touch as one list (the first one's kind): every list shows the document's style, so numbers typed straight
 * after bullets read as the same list, as the pages print them (joinTouchingLists in list-style.ts).
 */
function joinTouchingListNodes(nodes: RichNode[]): RichNode[] {
  const out: RichNode[] = [];
  for (const node of nodes) {
    const previous = out.at(-1);
    if (isListNode(node) && previous && isListNode(previous)) {
      out[out.length - 1] = { ...previous, content: [...(previous.content ?? []), ...(node.content ?? [])] };
    } else {
      out.push(node);
    }
  }
  return out;
}

/** The editor's document for a text in the markup format. An empty text is one empty paragraph. */
export function markupToDoc(text: string): RichNode {
  const content = linesToNodes(textLines(text, true));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** Inline nodes as markup: marks around the words, spaces kept outside them so they parse back. */
function inlineMarkup(nodes: RichNode[] = []) {
  return nodes
    .map((node) => {
      if (node.type !== "text" || !node.text) return "";
      // A star the student typed is a star, not a mark.
      const text = node.text.replace(/\*/g, "\\*");
      const bold = node.marks?.some((mark) => mark.type === "bold");
      const italic = node.marks?.some((mark) => mark.type === "italic");
      const wrap = bold && italic ? "***" : bold ? "**" : italic ? "*" : "";
      if (!wrap) return text;
      const [, lead, core, trail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? ["", "", text, ""];
      return core ? `${lead}${wrap}${core}${wrap}${trail}` : text;
    })
    .join("");
}

/** A paragraph's lines: a line break (Shift+Enter) starts a new line, which is a new paragraph in the markup. */
function paragraphLines(node: RichNode) {
  const lines: RichNode[][] = [[]];
  for (const child of node.content ?? []) {
    if (child.type === "hardBreak") lines.push([]);
    else lines[lines.length - 1].push(child);
  }
  // Leading spaces would read as an indent (a sub-list), so each line starts at its text; a paragraph that starts
  // like a list item ("1. ", "- ") gets a "\" so it reads back as a paragraph.
  return lines.map((line) => {
    const text = inlineMarkup(line).trimStart();
    return looksLikeListLine(text) ? `\\${text}` : text;
  });
}

const pad = (depth: number) => "  ".repeat(depth);

function blockLines(nodes: RichNode[], depth: number): string[] {
  return nodes.flatMap((node) => {
    if (node.type === "paragraph") return paragraphLines(node).map((line) => pad(depth) + line);
    if (node.type !== "bulletList" && node.type !== "orderedList") return [];
    const style: ListStyle = {
      type: (["1", "i", "a"] as const).find((type) => type === String(node.attrs?.type ?? "1").toLowerCase()) ?? "1",
      start: Number(node.attrs?.start ?? 1) || 1,
      suffix: node.attrs?.suffix === ")" ? ")" : ".",
    };
    return (node.content ?? []).flatMap((item, index) => {
      const marker = node.type === "bulletList" ? "-" : listMarker(style, index);
      const [first, ...rest] = item.content ?? [];
      const [firstLine = "", ...more] = first?.type === "paragraph" ? paragraphLines(first) : [""];
      return [
        `${pad(depth)}${marker} ${firstLine}`.trimEnd() + (firstLine ? "" : " "),
        ...more.filter((line) => line.trim()).map((line) => pad(depth + 1) + line),
        ...blockLines(first?.type === "paragraph" ? rest : (item.content ?? []), depth + 1),
      ];
    });
  });
}

/** The markup for an editor document. Empty paragraphs drop out; an empty list item stays as "- " so it survives a reload. */
export function docToMarkup(doc: RichNode): string {
  return blockLines(doc.content ?? [], 0)
    .filter((line) => line.trim())
    .join("\n");
}

/**
 * Text pasted from a PDF breaks every line where the page did. True when
 * most lines run on into a next line that starts in lower case: then the
 * paste is joined back into paragraphs (and the student is told, with an
 * undo).
 */
export function looksLikePdfText(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 3) return false;
  return (
    joinBrokenLines(text)
      .split(/\r?\n/)
      .filter((line) => line.trim()).length <=
    lines.length * 0.7
  );
}

/** A pasted reference list from a PDF: a line that doesn't start with "[n]" or "n." goes on the line above. */
export function joinWrappedReferences(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const marker = /^\s*(?:\[\d+\]|\d+[.)])\s*/;
  if (lines.filter((line) => marker.test(line)).length < 2) return text;
  const out: string[] = [];
  let joinedAny = false;
  for (const line of lines) {
    const previous = out.length - 1;
    if (previous >= 0 && !marker.test(line)) {
      // A URL or a word broken at a hyphen joins without a space.
      const joiner = /[-/]$/.test(out[previous]) ? "" : " ";
      out[previous] = out[previous] + joiner + line.trim();
      joinedAny = true;
    } else out.push(line.trim());
  }
  // Nothing wrapped: leave the paste exactly as it was.
  return joinedAny ? out.join("\n") : text;
}
