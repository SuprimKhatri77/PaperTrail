import { createHash } from "node:crypto";

import { plainText } from "@/lib/project-docs/markup";
import type { Block, DocKind, ProjectDoc, Section } from "@/lib/project-docs/model";
import { defaultDetails, newDoc, outlineChoices } from "@/lib/project-docs/outlines";
import type { UniversityKey } from "@/lib/project-docs/universities";

/*
 * Whether a download is still the project a code was first used for, judged by its text, never stored. The text is
 * cut into overlapping runs of five words ("shingles"), each hashed to 32 bits. The code keeps a sample of the
 * first real download's hashes: the smallest `sampleSize` of them, a fair random sample of that text. A later
 * download is the same project while enough of that sample is still in its text: a student who grows the draft,
 * fixes it or rewrites a chapter keeps most of it, another group's report keeps next to none.
 *
 * Only the student's own writing counts: headings, hints and table header rows come from the outline and are the
 * same in every draft of a format, so they would make every project look alike.
 */

export const shingleWords = 5;
export const sampleSize = 256;
/** Fewer shingles than this and the text is too short to tell projects apart: no sample is kept yet. */
export const minShingles = 400;
/** The share of the first download's sample a later download must still hold. */
export const minKept = 0.3;

function blockText(block: Block): string[] {
  switch (block.type) {
    case "text":
    case "references":
      return [block.text];
    case "figure":
      return [block.caption];
    case "table":
      return [block.caption, ...block.rows.slice(1).flat()];
    case "supervisorLog":
      return block.rows.slice(1).flat();
    case "weekLog":
      return [block.responsibilities, block.activities, block.observations];
  }
}

function sectionTexts(sections: readonly Section[]): string[] {
  return sections.flatMap((section) => [...section.blocks.flatMap(blockText), ...sectionTexts(section.children)]);
}

/** The words of the student's writing (the abstract and every section), lower-cased, without punctuation or markup. */
export function wordsOf(doc: Pick<ProjectDoc, "abstract" | "sections">) {
  return [doc.abstract, ...sectionTexts(doc.sections)]
    .map((text) => plainText(text))
    .join(" ")
    .toLowerCase()
    .normalize("NFKC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** As a signed 32-bit number, which Postgres' integer holds. */
function hash32(text: string) {
  return createHash("sha256").update(text).digest().readInt32BE(0);
}

function allShingles(doc: Pick<ProjectDoc, "abstract" | "sections">) {
  const words = wordsOf(doc);
  const hashes = new Set<number>();
  for (let at = 0; at + shingleWords <= words.length; at++) {
    hashes.add(hash32(words.slice(at, at + shingleWords).join(" ")));
  }
  return hashes;
}

const templates = new Map<string, Set<number>>();

/** What every new draft of this kind and format starts with (captions, table labels), in any of its outlines. */
function templateShingles(kind: DocKind, university: UniversityKey) {
  const key = `${kind}:${university}`;
  let hashes = templates.get(key);
  if (!hashes) {
    hashes = new Set<number>();
    const details = defaultDetails(kind, university);
    for (const choice of outlineChoices(university, kind)) {
      for (const hash of allShingles(newDoc(kind, choice.value, details))) hashes.add(hash);
    }
    templates.set(key, hashes);
  }
  return hashes;
}

/** Every distinct shingle hash of the student's writing, leaving out what the format's outlines start with. */
export function shingles(doc: Pick<ProjectDoc, "kind" | "details" | "abstract" | "sections">): Set<number> {
  const template = templateShingles(doc.kind, doc.details.university);
  const hashes = allShingles(doc);
  for (const hash of template) hashes.delete(hash);
  return hashes;
}

/** The sample to keep: the smallest hashes, or null when the text is too short to be told apart. */
export function sampleOf(hashes: ReadonlySet<number>): number[] | null {
  if (hashes.size < minShingles) return null;
  return [...hashes].sort((a, b) => a - b).slice(0, sampleSize);
}

/** The share of `sample` still in `hashes`. */
export function keptShare(sample: readonly number[], hashes: ReadonlySet<number>) {
  if (sample.length === 0) return 1;
  return sample.filter((hash) => hashes.has(hash)).length / sample.length;
}
