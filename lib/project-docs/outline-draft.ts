import { type Block, newId, type Section, tableBlock, textBlock } from "./model";

/*
 * What a starting outline is written as (outlines.ts, outlines-tu.ts): a
 * tree of titles with a hint each and the blocks to start from, turned into
 * sections with fresh ids by `build`. A part's word target stays here, out
 * of the saved draft.
 */

/**
 * How many words the Write with AI prompt asks for in a part, as [fewest, most] (agent-prompt.ts reads it by the
 * section's titles, so drafts made before it get it too). Set against the sample proposal and reports, which are
 * on the short side: these ask for fuller text.
 */
export type Words = [number, number];

export type Draft = {
  title: string;
  hint?: string;
  words?: Words;
  unnumbered?: boolean;
  blocks?: Block[];
  children?: Draft[];
};

export function build(drafts: Draft[]): Section[] {
  return drafts.map((draft) => ({
    id: newId(),
    title: draft.title,
    hint: draft.hint,
    ...(draft.unnumbered ? { unnumbered: true } : {}),
    blocks: draft.blocks ?? [textBlock()],
    children: build(draft.children ?? []),
  }));
}

/** A table with its header row filled in and `rows` empty rows under it. */
export function table(caption: string, header: string[], rows = 2) {
  const block = tableBlock(caption, header.length, rows + 1);
  block.rows[0] = [...header];
  return block;
}

/** A heading whose writing happens in its sub-sections: a short lead-in at most. */
export const leadIn = (hint: string, children: Draft[], title: string): Draft => ({ title, hint, children });

export const testCases = () =>
  table("Test Cases", ["Test Case", "Description", "Expected Result", "Actual Result", "Status"], 4);
