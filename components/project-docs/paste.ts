import type { Line } from "@/lib/project-docs/markup";
import { listMarker, listStyleOf } from "@/lib/project-docs/rich";

/*
 * What Word, Google Docs or a web page put on the clipboard as HTML, turned
 * into the editor's lines (markup.ts): paragraphs, bullet and numbered lists
 * with their depth, and **bold** / *italic*. Everything else (fonts,
 * colours, sizes, links) is dropped, since the document has one style.
 * Word's desktop app doesn't paste real lists: its list paragraphs carry
 * "mso-list: l0 level2" in their style and the marker as text in front.
 */

type Style = { bold: boolean; italic: boolean };
/** A line before its text is known. */
type LineHead =
  { kind: "text"; indent: number } | { kind: "bullets" | "numbered"; indent: number; marker: string | null };

const blockTags = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "PRE",
  "TR",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "DT",
  "DD",
]);
const skipTags = new Set(["STYLE", "SCRIPT", "META", "TITLE", "HEAD", "TEMPLATE", "svg", "IMG"]);

/** Word's bullets as pasted ("·" from the Symbol font, "o", "§" from Wingdings, …). */
const wordBullet = /^[·•o§▪■◦●·-]$/u;

function styleOf(element: Element, inherited: Style): Style {
  const css = (element.getAttribute("style") ?? "").toLowerCase();
  let { bold, italic } = inherited;
  if (element.tagName === "B" || element.tagName === "STRONG") bold = true;
  if (element.tagName === "I" || element.tagName === "EM") italic = true;
  // Google Docs wraps everything in <b style="font-weight:normal">.
  const weight = css.match(/font-weight:\s*([a-z0-9]+)/)?.[1];
  if (weight) bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
  const fontStyle = css.match(/font-style:\s*([a-z]+)/)?.[1];
  if (fontStyle) italic = fontStyle === "italic" || fontStyle === "oblique";
  return { bold, italic };
}

/** Inline text with marks, collapsed the way the page showed it. */
class LineBuilder {
  private parts: { text: string; style: Style }[] = [];
  add(text: string, style: Style) {
    this.parts.push({ text, style });
  }
  get empty() {
    return !this.parts.some((part) => part.text.trim());
  }
  /** The markup for the line: runs of the same style merged, marks kept off the spaces around them. */
  take(): string {
    const merged: { text: string; style: Style }[] = [];
    for (const part of this.parts) {
      // A star in the pasted text is a star, not a mark.
      const text = part.text.replace(/[\s ]+/g, " ").replace(/\*/g, "\\*");
      const last = merged[merged.length - 1];
      if (last && last.style.bold === part.style.bold && last.style.italic === part.style.italic) last.text += text;
      else merged.push({ text, style: part.style });
    }
    this.parts = [];
    return merged
      .map(({ text, style }) => {
        const wrap = style.bold && style.italic ? "***" : style.bold ? "**" : style.italic ? "*" : "";
        const [, lead, core, trail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? ["", "", text, ""];
        return wrap && core ? `${lead}${wrap}${core}${wrap}${trail}` : text;
      })
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
}

export function htmlToLines(html: string): Line[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const lines: Line[] = [];
  const current = new LineBuilder();
  // The line being built: a paragraph or a list item, and how deep.
  let pending: LineHead = { kind: "text", indent: 0 };

  function flush() {
    const text = current.take();
    // An empty list item stays (it's a place to type); an empty paragraph doesn't.
    if (text || pending.kind !== "text") lines.push({ ...pending, text } as Line);
    pending = { kind: "text", indent: pending.kind === "text" ? pending.indent : pending.indent + 2 };
  }

  function startLine(line: LineHead) {
    if (!current.empty || pending.kind !== "text") flush();
    pending = line;
  }

  function walk(node: Node, style: Style, depth: number) {
    if (node.nodeType === Node.TEXT_NODE) {
      current.add(node.textContent ?? "", style);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    const tag = element.tagName;
    if (skipTags.has(tag) || tag.includes(":")) return; // o:p and other Office tags
    const css = (element.getAttribute("style") ?? "").toLowerCase();
    if (/mso-list:\s*ignore/.test(css) || /display:\s*none/.test(css)) return;
    const own = styleOf(element, style);

    if (tag === "BR") {
      // A line break inside a list item goes on under the item; elsewhere it's a new paragraph.
      flush();
      return;
    }
    if (tag === "UL" || tag === "OL") {
      if (!current.empty) flush();
      const listStyle = tag === "OL" ? listStyleOf(`${olType(element)}.`) : null;
      const start = Number(element.getAttribute("start") ?? 1) || 1;
      let index = 0;
      for (const child of element.children) {
        if (child.tagName === "LI") {
          const marker = listStyle ? listMarker({ ...listStyle, start }, index++) : null;
          startLine({ kind: listStyle ? "numbered" : "bullets", indent: depth * 2, marker });
          for (const inner of child.childNodes) walk(inner, own, depth + 1);
          flush();
        } else walk(child, own, depth + 1);
      }
      pending = { kind: "text", indent: 0 };
      return;
    }
    const wordList = css.match(/mso-list:\s*l\d+\s+level(\d+)/);
    if (wordList && tag === "P") {
      const level = Number(wordList[1]) - 1;
      const marker = wordMarker(element);
      const numbered = marker && !wordBullet.test(marker) ? marker.replace(/[^\w.)]/g, "") : null;
      startLine(
        numbered && /^(?:\d{1,3}|[ivxlc]{1,6}|[a-z])[.)]$/i.test(numbered)
          ? { kind: "numbered", indent: level * 2, marker: numbered.toLowerCase() }
          : { kind: "bullets", indent: level * 2, marker: null },
      );
      for (const child of element.childNodes) walk(child, own, depth);
      flush();
      pending = { kind: "text", indent: 0 };
      return;
    }
    if (blockTags.has(tag) || tag === "LI") {
      if (!current.empty) flush();
      for (const child of element.childNodes) walk(child, own, depth);
      if (!current.empty) flush();
      return;
    }
    if (tag === "TD" || tag === "TH") {
      if (!current.empty) current.add(" ", style);
      for (const child of element.childNodes) walk(child, own, depth);
      return;
    }
    for (const child of element.childNodes) walk(child, own, depth);
  }

  walk(doc.body, { bold: false, italic: false }, 0);
  if (!current.empty) flush();
  return lines.filter((line) => line.kind !== "text" || line.text);
}

/** An <ol>'s numbering: its type attribute, or list-style-type on it or its first item (Google Docs). */
function olType(element: Element) {
  const type = element.getAttribute("type");
  if (type) return type === "I" ? "i" : type === "A" ? "a" : type;
  const css =
    `${element.getAttribute("style") ?? ""} ${element.querySelector("li")?.getAttribute("style") ?? ""}`.toLowerCase();
  if (/list-style-type:\s*(lower|upper)-roman/.test(css)) return "i";
  if (/list-style-type:\s*(lower|upper)-(alpha|latin)/.test(css)) return "a";
  return "1";
}

/** The marker Word put in front of a list paragraph, in its "mso-list: Ignore" span. */
function wordMarker(element: Element) {
  for (const span of element.querySelectorAll("span")) {
    if (/mso-list:\s*ignore/i.test(span.getAttribute("style") ?? ""))
      return (span.textContent ?? "").replace(/[\s ]+/g, "");
  }
  return null;
}
