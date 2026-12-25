/* Made-up drafts for the codes tests. */
import { textBlock } from "@/lib/project-docs/model";
import { newDoc } from "@/lib/project-docs/outlines";

/** `count` words of made-up writing, the same for the same seed. */
export function writing(seed: number, count: number) {
  let state = seed;
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    words.push(`w${state % 5000}`);
  }
  return words.join(" ");
}

/** A report whose first section holds `text`. */
export function reportWith(text: string) {
  const doc = newDoc("report");
  doc.sections[0]!.blocks = [textBlock(text)];
  return doc;
}
