import { listMarker, listStyleOf, type Paragraph, parseText, plainText } from "./markup";
import { type ListStyle, listStyles, type ProjectDoc, type Section } from "./model";

/*
 * One look for every list in a document: bullets, 1., i. or a. A student
 * picks it once (Objectives may differ); until then the first list they
 * write decides it. The marker each list was typed with no longer matters:
 * the preview, the PDF and Word all draw the document's style, and the
 * writing boxes show it too.
 */

export { type ListStyle, listStyles };

/** What one level of a list shows: a bullet or a kind of number. */
export type LevelStyle = ListStyle | "circle" | "square";

export const listStyleNames: Record<ListStyle, { sample: string; name: string }> = {
  disc: { sample: "•", name: "Bullets" },
  decimal: { sample: "1.", name: "Numbers" },
  roman: { sample: "i.", name: "Roman numerals" },
  alpha: { sample: "a.", name: "Letters" },
};

/** Each style's first three levels, the way reports nest them (1. → i. → •). */
const levelStyles: Record<ListStyle, LevelStyle[]> = {
  disc: ["disc", "circle", "square"],
  decimal: ["decimal", "roman", "disc"],
  roman: ["roman", "alpha", "disc"],
  alpha: ["alpha", "roman", "disc"],
};

const bulletCycle = ["disc", "circle", "square"] as const;
export type BulletStyle = (typeof bulletCycle)[number];
export const bulletGlyphs: Record<BulletStyle, string> = { disc: "•", circle: "o", square: "▪" };

/** What the list `depth` levels down (0 = top) shows. Below the third level, bullets cycle like Word's. */
export function levelStyle(style: ListStyle, depth: number): LevelStyle {
  const levels = levelStyles[style];
  if (depth < levels.length) return levels[depth];
  const last = bulletCycle.indexOf(levels[levels.length - 1] as BulletStyle);
  return bulletCycle[(last + 1 + depth - levels.length) % bulletCycle.length];
}

export function isBullet(level: LevelStyle): level is BulletStyle {
  return (bulletCycle as readonly string[]).includes(level);
}

const numberTypes = { decimal: "1", roman: "i", alpha: "a" } as const;

/**
 * The marker of the item at `index` (from 0) in a list at this level.
 * `start` keeps a numbered list's first number (a list typed from "3." goes on at 3).
 */
export function levelMarker(level: LevelStyle, index: number, start = 1) {
  if (isBullet(level)) return bulletGlyphs[level];
  return listMarker({ type: numberTypes[level], start, suffix: "." }, index);
}

type List = Extract<Paragraph, { kind: "bullets" | "numbered" }>;

/**
 * The paragraphs with lists that touch joined into one: typed as bullets and
 * numbers they were two lists, but in one style they read as one, so the
 * numbering carries on. The first list's kind and start stay.
 */
export function joinTouchingLists(paragraphs: Paragraph[]): Paragraph[] {
  const out: Paragraph[] = [];
  for (const paragraph of paragraphs) {
    const previous = out.at(-1);
    if (paragraph.kind !== "paragraph" && previous && previous.kind !== "paragraph") {
      out[out.length - 1] = { ...previous, items: [...previous.items, ...paragraph.items] } as List;
    } else {
      out.push(paragraph);
    }
  }
  return out;
}

/** Where a list starts counting: from its first typed number when it was typed as a numbered list, else 1. */
export function listStart(list: List) {
  const marker = list.kind === "numbered" ? list.items[0]?.marker : null;
  return marker ? listStyleOf(marker).start : 1;
}

/** Whether a section is (or sits under) the Objectives, whose lists may have their own style. */
export function isObjectivesTitle(title: string) {
  return /objective/i.test(plainText(title));
}

/** The ids of the sections that are the Objectives or sit under them. */
export function objectivesSectionIds(sections: Section[], inside = false, ids = new Set<string>()) {
  for (const section of sections) {
    const objectives = inside || isObjectivesTitle(section.title);
    if (objectives) ids.add(section.id);
    objectivesSectionIds(section.children, objectives, ids);
  }
  return ids;
}

/** The style of the first list in `text` that has something written in it. */
export function firstListStyle(text: string): ListStyle | null {
  for (const block of parseText(text)) {
    if (block.kind === "paragraph") continue;
    if (!block.items.some((item) => item.runs.some((run) => run.text.trim()))) continue;
    const marker = block.kind === "numbered" ? block.items[0]?.marker : null;
    if (!marker) return "disc";
    const type = listStyleOf(marker).type;
    return type === "1" ? "decimal" : type === "i" ? "roman" : "alpha";
  }
  return null;
}

/** Text blocks of these sections, in reading order. */
function sectionTexts(sections: Section[], keep: (section: Section) => boolean): string[] {
  return sections.flatMap((section) => [
    ...(keep(section) ? section.blocks.flatMap((block) => (block.type === "text" ? [block.text] : [])) : []),
    ...sectionTexts(section.children, keep),
  ]);
}

function firstIn(texts: string[]) {
  for (const text of texts) {
    const style = firstListStyle(text);
    if (style) return style;
  }
  return null;
}

/**
 * The style every list in the document shows (the Objectives' lists aside):
 * the one picked, else the first list written outside the Objectives, else
 * the Objectives' first list, else bullets.
 */
export function documentListStyle(doc: ProjectDoc): ListStyle {
  if (doc.details.listStyle) return doc.details.listStyle;
  const objectives = objectivesSectionIds(doc.sections);
  return (
    firstIn([
      ...sectionTexts(doc.sections, (section) => !objectives.has(section.id)),
      doc.acknowledgement,
      doc.abstract,
    ]) ??
    firstIn(sectionTexts(doc.sections, (section) => objectives.has(section.id))) ??
    "disc"
  );
}

/** The style of the lists in the Objectives: the one picked for them, else the document's. */
export function objectivesListStyle(doc: ProjectDoc): ListStyle {
  return doc.details.objectivesListStyle ?? documentListStyle(doc);
}

/** Both, for drawing a document. */
export function listStylesOf(doc: ProjectDoc) {
  return {
    document: documentListStyle(doc),
    objectives: objectivesListStyle(doc),
    objectivesIds: objectivesSectionIds(doc.sections),
  };
}
export type DocListStyles = ReturnType<typeof listStylesOf>;
