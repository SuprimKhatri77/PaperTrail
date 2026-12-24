import { plainText } from "./markup";
import { type DocKind, type ProjectDoc, reportLike, type Section } from "./model";
import { layoutOf, type UniversityKey } from "./universities";

/*
 * Numbers for headings ("4.", "4.1", "4.1.1"; in the report "Chapter 4",
 * "4.1", "4.1.1") and captions ("Figure 4.1", "Table 6.2"). Figures and
 * tables count separately within each top-level section, the way the
 * approved proposal and report number them. Unnumbered sections (the
 * report's REFERENCES and APPENDIX) skip the count; their figures and tables
 * are numbered A.1, A.2, … so they don't pass for the last chapter's.
 * A format that numbers across the document (Pokhara's internship report:
 * "Figure 1", "Table 3") counts each kind once, from the first chapter to the
 * appendix.
 */

export type NumberedSection = Omit<Section, "children"> & {
  /** "4" for a top-level section, "4.1", "4.1.1" below it; "" when unnumbered. */
  number: string;
  depth: 1 | 2 | 3;
  children: NumberedSection[];
};

export type Numbering = {
  sections: NumberedSection[];
  /** Caption label by block id: "Figure 4.1", "Table 6.1". */
  captions: Map<string, string>;
};

type Counters = { figure: number; table: number };

/** How captions count: per chapter ("Figure 4.1") or across the document ("Figure 4"). */
export type CaptionNumbering = "chapter" | "document";

export function numberSections(sections: Section[], captionNumbering: CaptionNumbering = "chapter"): Numbering {
  const captions = new Map<string, string>();
  const appendix: Counters = { figure: 0, table: 0 };
  const whole: Counters = { figure: 0, table: 0 };

  function walk(
    list: Section[],
    prefix: string | null,
    depth: number,
    counters: Counters,
    top: string,
  ): NumberedSection[] {
    let index = 0;
    return list.map((section) => {
      // A week of the internship's weekly log prints as "Week 1", not "3.2.1 Week 1" (the sample's), and doesn't count.
      const week = section.blocks.some((block) => block.type === "weekLog");
      const unnumbered = prefix === null || week || (depth === 1 && Boolean(section.unnumbered));
      const number = unnumbered ? "" : prefix ? `${prefix}.${++index}` : `${++index}`;
      // Each top-level section starts its own figure and table count; unnumbered ones share the appendix's.
      const count = depth > 1 ? counters : unnumbered ? appendix : { figure: 0, table: 0 };
      const label = depth > 1 ? top : unnumbered ? "A" : number;
      for (const block of section.blocks) {
        if (captionNumbering === "document") {
          if (block.type === "figure") captions.set(block.id, `Figure ${++whole.figure}`);
          if (block.type === "table") captions.set(block.id, `Table ${++whole.table}`);
          continue;
        }
        if (block.type === "figure") captions.set(block.id, `Figure ${label}.${++count.figure}`);
        if (block.type === "table") captions.set(block.id, `Table ${label}.${++count.table}`);
      }
      return {
        ...section,
        number,
        depth: Math.min(depth, 3) as 1 | 2 | 3,
        children: walk(section.children, unnumbered ? null : number, depth + 1, count, label),
      };
    });
  }

  return { sections: walk(sections, "", 1, { figure: 0, table: 0 }, ""), captions };
}

/** A document's sections numbered, its captions counted the way its format and kind count them. */
export function numberDoc(doc: Pick<ProjectDoc, "kind" | "details" | "sections">): Numbering {
  return numberSections(doc.sections, layoutOf(doc.details, doc.kind).captionNumbering ?? "chapter");
}

/**
 * Whether the section opens a new page: every chapter of the report (and its
 * REFERENCES, APPENDIX), and the proposal's References (the top-level section
 * holding the reference list). The proposal's numbered sections run on, like
 * the approved proposal.
 */
export function startsPage(section: Pick<NumberedSection, "depth" | "blocks">, kind: DocKind) {
  // The supervisor log is a page of its own, at any depth (the report's is under the APPENDIX), and so is each week of
  // the internship report's weekly log.
  if (section.blocks.some((block) => block.type === "supervisorLog" || block.type === "weekLog")) return true;
  if (section.depth !== 1) return false;
  return reportLike(kind) || section.blocks.some((block) => block.type === "references");
}

/**
 * The heading as printed: "1. Introduction", "1.1 Context and Importance";
 * in the report "Chapter 1 Introduction", or "Chapter 1: Introduction" in a
 * format whose chapters have the colon. Unnumbered sections print the title alone.
 */
export function headingLabel(
  section: Pick<NumberedSection, "number" | "depth" | "title">,
  kind: DocKind = "proposal",
  university: UniversityKey = "pu",
) {
  const title = plainText(section.title).trim() || "Untitled section";
  if (!section.number) return title;
  if (section.depth === 1) {
    if (kind === "proposal") return `${section.number}. ${title}`;
    const colon = layoutOf(university, kind).chapterHeading === "colon";
    return `Chapter ${section.number}${colon ? ":" : ""} ${title}`;
  }
  return `${section.number} ${title}`;
}

/** Every heading in reading order, for the table of contents. */
export function flattenSections(sections: NumberedSection[]): NumberedSection[] {
  return sections.flatMap((section) => [section, ...flattenSections(section.children)]);
}

/**
 * "Figure 4.1: Use Case Diagram" in the proposal, "Figure 4.1 Use Case
 * Diagram" in the report (as each approved document prints them); just the
 * label while the caption is empty.
 */
export function captionText(label: string, caption: string, kind: DocKind = "proposal") {
  const text = plainText(caption).trim();
  if (!text) return label;
  return kind === "report" ? `${label} ${text}` : `${label}: ${text}`;
}

/** Figures or tables in reading order with their full captions, for the report's lists. */
export function captionList(
  sections: NumberedSection[],
  captions: Map<string, string>,
  type: "figure" | "table",
  kind: DocKind,
) {
  return flattenSections(sections).flatMap((section) =>
    section.blocks.flatMap((block) =>
      block.type === type
        ? [{ id: block.id, text: captionText(captions.get(block.id) ?? "", block.caption, kind) }]
        : [],
    ),
  );
}
