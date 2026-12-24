import { figureDrawn } from "./canvas";
import { type Block, maxDepth, newId, type Section, textBlock } from "./model";

/*
 * Changes to the outline, as pure functions that return new arrays (React
 * state stays immutable). Sections are addressed by id anywhere in the tree.
 */

function mapTree(sections: Section[], id: string, change: (section: Section) => Section): Section[] {
  return sections.map((section) =>
    section.id === id ? change(section) : { ...section, children: mapTree(section.children, id, change) },
  );
}

/** Applies `change` to the list (top level or some section's children) that holds `id`. */
function mapListOf(sections: Section[], id: string, change: (list: Section[], index: number) => Section[]): Section[] {
  const index = sections.findIndex((section) => section.id === id);
  if (index !== -1) return change(sections, index);
  return sections.map((section) => ({ ...section, children: mapListOf(section.children, id, change) }));
}

export function newSection(title = ""): Section {
  return { id: newId(), title, blocks: [textBlock()], children: [] };
}

export function updateSection(
  sections: Section[],
  id: string,
  patch: Partial<Pick<Section, "title" | "blocks" | "unnumbered">>,
) {
  return mapTree(sections, id, (section) => ({ ...section, ...patch }));
}

export function removeSection(sections: Section[], id: string) {
  return mapListOf(sections, id, (list, index) => list.toSpliced(index, 1));
}

/** Moves a section one place up (-1) or down (1) among its siblings. */
export function moveSection(sections: Section[], id: string, direction: -1 | 1) {
  return mapListOf(sections, id, (list, index) => {
    const target = index + direction;
    if (target < 0 || target >= list.length) return list;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
}

/** Adds a section right after `id`, at the same level. */
export function addSectionAfter(sections: Section[], id: string, section = newSection()) {
  return mapListOf(sections, id, (list, index) => list.toSpliced(index + 1, 0, section));
}

/** Adds a sub-section at the end of `id`'s children (when that's still within three levels). */
export function addSubsection(sections: Section[], id: string, section = newSection()) {
  if (depthOf(sections, id) >= maxDepth) return sections;
  return mapTree(sections, id, (parent) => ({ ...parent, children: [...parent.children, section] }));
}

/** 1 for a top-level section; 0 when it isn't in the tree. */
export function depthOf(sections: Section[], id: string, depth = 1): number {
  for (const section of sections) {
    if (section.id === id) return depth;
    const inner = depthOf(section.children, id, depth + 1);
    if (inner) return inner;
  }
  return 0;
}

function updateBlocks(sections: Section[], sectionId: string, change: (blocks: Block[]) => Block[]) {
  return mapTree(sections, sectionId, (section) => ({ ...section, blocks: change(section.blocks) }));
}

export function insertBlock(sections: Section[], sectionId: string, index: number, block: Block) {
  return updateBlocks(sections, sectionId, (blocks) => blocks.toSpliced(index, 0, block));
}

/**
 * Changes some fields of a block, on whatever the document is now: an image
 * that finishes processing after more typing changes only its own field.
 * A block that is gone by then (removed, or a new proposal) is left alone.
 */
export function patchBlock<Type extends Block>(
  sections: Section[],
  sectionId: string,
  blockId: string,
  patch: Partial<Omit<Type, "id" | "type">>,
) {
  return updateBlocks(sections, sectionId, (blocks) =>
    blocks.map((item) => (item.id === blockId ? ({ ...item, ...patch } as Block) : item)),
  );
}

/** The id of the section that holds this block, wherever it is in the tree. */
export function sectionIdOfBlock(sections: Section[], blockId: string): string | undefined {
  for (const section of sections) {
    if (section.blocks.some((block) => block.id === blockId)) return section.id;
    const inner = sectionIdOfBlock(section.children, blockId);
    if (inner) return inner;
  }
  return undefined;
}

/** The block with this id, wherever it is in the tree. */
export function findBlock(sections: Section[], blockId: string): Block | undefined {
  for (const section of sections) {
    const found = section.blocks.find((block) => block.id === blockId) ?? findBlock(section.children, blockId);
    if (found) return found;
  }
  return undefined;
}

export function removeBlock(sections: Section[], sectionId: string, blockId: string) {
  return updateBlocks(sections, sectionId, (blocks) => blocks.filter((item) => item.id !== blockId));
}

export function moveBlock(sections: Section[], sectionId: string, blockId: string, direction: -1 | 1) {
  return updateBlocks(sections, sectionId, (blocks) => {
    const index = blocks.findIndex((item) => item.id === blockId);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= blocks.length) return blocks;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
}

/** Whether a section (or anything under it) has something the student wrote or added. */
export function hasContent(section: Section): boolean {
  return (
    section.blocks.some((block) =>
      block.type === "text" || block.type === "references"
        ? block.text.replace(/^\s*-\s*$/gm, "").trim() !== ""
        : block.type === "figure"
          ? block.imageId !== null || block.gantt !== undefined || figureDrawn(block)
          : block.type === "weekLog"
            ? [block.date, block.responsibilities, block.activities, block.observations].some((text) => text.trim())
            : block.rows.slice(1).some((row) => row.some((cell) => cell.trim())),
    ) || section.children.some(hasContent)
  );
}

/** Table edits: rows and columns. */
export const tableEdits = {
  addRow: (rows: string[][]) => [...rows, Array.from({ length: rows[0]?.length ?? 1 }, () => "")],
  removeRow: (rows: string[][], index: number) => (rows.length > 1 ? rows.toSpliced(index, 1) : rows),
  addColumn: (rows: string[][]) => rows.map((row) => [...row, ""]),
  removeColumn: (rows: string[][], index: number) =>
    rows[0] && rows[0].length > 1 ? rows.map((row) => row.toSpliced(index, 1)) : rows,
  setCell: (rows: string[][], row: number, column: number, value: string) =>
    rows.map((cells, index) => (index === row ? cells.map((cell, at) => (at === column ? value : cell)) : cells)),
  /**
   * Cells copied from Word, Excel or Google Sheets arrive as tab-separated
   * lines; they fill the table from (row, column), growing it as needed.
   * Pasted into the very first cell of a template table, they replace it:
   * the table becomes the pasted size, as long as that drops only empty cells.
   */
  paste: (rows: string[][], row: number, column: number, text: string) => {
    const pasted = text
      .replace(/\r/g, "")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => line.split("\t"));
    const pastedWidth = column + Math.max(...pasted.map((line) => line.length));
    let width = Math.max(rows[0]?.length ?? 0, pastedWidth);
    let height = Math.max(rows.length, row + pasted.length);
    if (row === 0 && column === 0) {
      // The template's own heading (row 0) is replaced by the pasted one, so only the body cells count as the student's.
      const dropsText = rows.some(
        (cells, r) => r > 0 && cells.some((cell, c) => (r >= pasted.length || c >= pastedWidth) && cell.trim() !== ""),
      );
      if (!dropsText) {
        width = pastedWidth;
        height = pasted.length;
      }
    }
    return Array.from({ length: height }, (_, r) =>
      Array.from({ length: width }, (_, c) => pasted[r - row]?.[c - column] ?? rows[r]?.[c] ?? ""),
    );
  },
};
