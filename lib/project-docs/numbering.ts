import { plainText } from "./markup";
import type { Section } from "./model";

/*
 * Numbers for headings ("4.", "4.1", "4.1.1") and captions ("Figure 4.1",
 * "Table 6.2"). Figures and tables count separately within each top-level
 * section, the way the approved proposals number them.
 */

export type NumberedSection = Omit<Section, "children"> & {
  /** "4" for a top-level section, "4.1", "4.1.1" below it. */
  number: string;
  depth: 1 | 2 | 3;
  children: NumberedSection[];
};

export type Numbering = {
  sections: NumberedSection[];
  /** Caption label by block id: "Figure 4.1", "Table 6.1". */
  captions: Map<string, string>;
};

export function numberSections(sections: Section[]): Numbering {
  const captions = new Map<string, string>();

  function walk(list: Section[], prefix: string, depth: number, counters: { figure: number; table: number }): NumberedSection[] {
    return list.map((section, index) => {
      const number = prefix ? `${prefix}.${index + 1}` : `${index + 1}`;
      // Each top-level section starts its own figure and table count.
      const count = depth === 1 ? { figure: 0, table: 0 } : counters;
      const top = number.split(".")[0];
      for (const block of section.blocks) {
        if (block.type === "figure") captions.set(block.id, `Figure ${top}.${++count.figure}`);
        if (block.type === "table") captions.set(block.id, `Table ${top}.${++count.table}`);
      }
      return {
        ...section,
        number,
        depth: Math.min(depth, 3) as 1 | 2 | 3,
        children: walk(section.children, number, depth + 1, count),
      };
    });
  }

  return { sections: walk(sections, "", 1, { figure: 0, table: 0 }), captions };
}

/** The heading as printed: "1. Introduction", "1.1 Context and Importance". */
export function headingLabel(section: Pick<NumberedSection, "number" | "depth" | "title">) {
  const title = plainText(section.title).trim() || "Untitled section";
  return `${section.number}${section.depth === 1 ? "." : ""} ${title}`;
}

/** Every heading in reading order, for the table of contents. */
export function flattenSections(sections: NumberedSection[]): NumberedSection[] {
  return sections.flatMap((section) => [section, ...flattenSections(section.children)]);
}

/** "Figure 4.1: Use Case Diagram"; just the label while the caption is empty. */
export function captionText(label: string, caption: string) {
  const text = plainText(caption).trim();
  return text ? `${label}: ${text}` : label;
}
