import "server-only";

import { agentDiagramExamples, type AgentDiagramKind } from "./agent-diagrams";
import { agentParts, leadInNote, type OutlineLine, outline } from "./agent";
import type { DocKind, ProjectDoc } from "./model";
import type { Words } from "./outline-draft";
import { wordTargets, wordsKey } from "./outlines";
import { universityOf } from "./universities";

/*
 * The "Write with AI" prompt (agent.ts explains the reply format). Built on the server only: it is what the AI
 * prompt tier sells, so the page gets it from /api/project-docs/prompt after the code is checked, never in its code.
 */

export function agentPrompt(doc: ProjectDoc): string {
  const university = universityOf(doc.details);
  const kind = doc.kind;
  const name = kind === "internship" ? "internship report" : kind;
  const tense =
    kind === "proposal"
      ? 'It is a proposal: the system isn\'t built yet, so describe it in the future tense ("the system will …").'
      : kind === "internship"
        ? "It is an internship report: the internship is over, so describe the organization in the present tense and the work you did there in the past tense, in the first person (I)."
        : "It is the final report: the system is built, so describe the work done in the past tense and the system in the present tense.";
  const about =
    kind === "internship"
      ? "About the internship, if the student hasn't told you below: the organization, their role, the project they worked on and its technology."
      : "What the project is, if the student hasn't told you below: its topic, who uses it, what it does, and the technology if they know it.";
  // The internship report is the intern's own account (the tense says so): "I" for their work.
  const person =
    kind === "internship"
      ? 'Formal academic English: "I" only for your own work, as below, and never "we".'
      : 'Formal academic English, in the third person ("the system", "this project"); no "I" or "we" outside the acknowledgement.';
  // A heading that gets no writing is there for its number and place only: no "@@", so nothing is written under it.
  const lines = outline(doc);
  const words = partWords(doc, lines);
  const replies = replyStarts(lines, words);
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
    .flatMap((line, index) => {
      const start = replies.indexOf(index);
      const heading = replies.length > 1 && start >= 0 ? [`== Reply ${start + 1} of ${replies.length} ==`] : [];
      const target = words.get(line);
      // A heading with more than a lead-in to write (its outline says how much) isn't told it's short.
      const lineNote = target && target[1] > leadInWords[1] ? line.note.replace(leadInNote, "") : line.note;
      const note = [target ? `${target[0]}-${target[1]} words` : "", lineNote].filter(Boolean).join(". ");
      return [
        ...heading,
        line.part ? `@@ ${line.marker}${note ? `\n   (${note})` : ""}` : `   ${line.marker} (no text: ${line.note})`,
      ];
    })
    .join("\n");
  // More than a reply's worth: the student picks chapter by chapter (fuller) or all in one reply (cut short).
  const ask =
    replies.length > 1
      ? `
2. How they want the ${name}:
   - Chapter by chapter (recommended): ${replies.length} replies, fuller text; they type "continue" for the next.
   - All in one reply: quicker, but most AI apps cut long replies short, so the text gets thinner or stops partway (fine on a plan with long replies; "continue" gets the rest).`
      : "";
  const chapters =
    replies.length > 1
      ? `- Chapter by chapter: write one reply's parts (the outline marks each, "== Reply 2 of ${replies.length} =="), end its code block with "@@ continue" and stop; on "continue", write the next. The last reply ends without it.
- All in one reply: write every part. `
      : "- ";
  return `You are helping a student write the ${name} for their ${university.name} ${university.programme} project. The student pastes your replies into Hernehoraa, which reads them by the format rules below and lays the ${name} out in the university's format, so keep to those rules exactly.

## Before you write
First only ask, in plain words, with no code block and no "@@" lines:
1. ${about}${ask}
Then wait for the answers.${replies.length > 1 ? "" : " If they have told you what the project is, skip the question and write it."}

## Replies
${chapters}If you run out of room, stop at the end of a part and end the code block with "@@ continue"; on "continue", go on from the next part.
- Never shorten the text to fit: write each part in full, and leave the rest for "continue".
- If a reply was cut off mid-part, start the next with that part again: Hernehoraa keeps the later copy.

## How to write it
- ${person}
- ${tense}
- Write each part at about the words its note gives ("250-400 words"), reached with substance, never by repeating a point or padding.
- Go deep, on this project: why the problem matters to its users, how each feature works step by step, why each tool, method or design was chosen. Give each feature or module a paragraph of its own: who uses it, what goes in, what the system does and what comes out. Name its real screens, data, algorithms and tools. No filler that would fit any project.
- Decide sensibly what the student hasn't said, and keep to it: the same users, features, data and tools in every part.
- Write the way a careful student writes, not the way a chatbot does: plain, specific words, and sentences of different lengths. None of the stock phrases ("in today's fast-paced world", "delve", "seamless", "robust", "leverage", "plays a crucial role", "a testament to"), no paragraph opening with "Moreover", "Furthermore" or "Additionally", and no strings of three adjectives. Don't use em dashes (—): a comma, a colon or a new sentence does it.
- Placeholders in square brackets only for facts from outside the project that you can't know: survey results, the people's names, the college, e.g. [number of users surveyed]. Decide what is the project's own to decide (response times, how many weeks a phase takes, how many test users) and write sensible values. Set it in Nepal unless told otherwise: realistic costs in NPR, eSewa or Khalti if it takes payments.
- Don't ask for the students', supervisor's or college's names: the student fills those in Hernehoraa.
- No citations and no references: the student adds real sources in Hernehoraa. Don't write [1] or (Author, Year) in the text. Name an existing system only when it is well known and you are sure it exists; otherwise describe it by its kind.
- ${diagramsRule}
- Bullets only where a part's note asks for them, each a full sentence or two.

## Format rules
- Each reply is one code block (\`\`\`text … \`\`\`) holding its parts, with nothing after it.
- Start each part on its own line with "@@ ", then its number and title exactly as in the outline, e.g. "@@ ${exampleMarker(doc)}". Keep the outline's order and write every part that starts with "@@" in the outline; the lines without it are only there to show where things are.
- Under that line, the part's text: one paragraph per line, with a blank line between paragraphs.
- A bullet line starts with "- ". A numbered line starts with "1. ", "2. ", … You may use **bold** and *italic*. Nothing else: no "#" headings, no sub-headings of your own, no code blocks, no \`inline code\` (codes, IDs and file names as plain text), no horizontal rules.
- A table: under its "@@ Table …" line, one row per line with " | " between the cells, the header row first, with the columns given (name placeholder columns such as "System A" after real systems).${diagramFormat}

## Outline
${outlineText}

## The student's project
`;
}

/** A lead-in's words, and a part's that its outline doesn't set (renamed, or added by the student). */
const leadInWords: Words = [30, 70];
const partWordsByKind: Record<DocKind, Words> = { proposal: [150, 250], report: [250, 400], internship: [200, 300] };

/** How many words each text part asks for, by its line: its outline's target (outlines.ts), else a default. */
function partWords(doc: ProjectDoc, lines: OutlineLine[]): Map<OutlineLine, Words> {
  const targets = wordTargets(doc.details.university, doc.kind);
  const words = new Map<OutlineLine, Words>();
  for (const line of lines) {
    if (line.part?.kind !== "text" || !line.titles) continue;
    const parent = line.parent ?? false;
    words.set(line, targets.get(wordsKey(line.titles, parent)) ?? (parent ? leadInWords : partWordsByKind[doc.kind]));
  }
  return words;
}

/** About how many words a reply holds before the model starts squeezing the text. */
const replyWords = 2000;

/**
 * Where each reply starts when the student asks for it chapter by chapter, as indexes in `lines`: whole chapters
 * (top-level sections), the front parts with the first, and short chapters together up to about `replyWords`.
 */
function replyStarts(lines: OutlineLine[], words: Map<OutlineLine, Words>): number[] {
  const weight = (line: OutlineLine) => {
    const target = words.get(line);
    if (target) return (target[0] + target[1]) / 2;
    if (line.part?.kind === "abstract") return 200;
    if (line.part?.kind === "acknowledgement") return 150;
    if (line.part?.kind === "table" || line.part?.kind === "diagram" || line.part?.kind === "abbreviations") return 80;
    return 0;
  };
  // The chapters, each as where it starts and how many words it holds; the front parts count with the first.
  const chapters: { start: number; words: number }[] = [];
  let seenChapter = false;
  lines.forEach((line, index) => {
    // A chapter starts at each top-level heading after the first (the first one's chapter starts with the front).
    if (line.titles?.length === 1 && chapters.length > 0 && seenChapter) chapters.push({ start: index, words: 0 });
    else if (chapters.length === 0) chapters.push({ start: 0, words: 0 });
    if (line.titles?.length === 1) seenChapter = true;
    chapters[chapters.length - 1].words += weight(line);
  });
  const starts: number[] = [];
  let held = 0;
  for (const chapter of chapters) {
    if (chapter.words === 0) continue;
    if (starts.length === 0 || held + chapter.words > replyWords) {
      starts.push(chapter.start);
      held = 0;
    }
    held += chapter.words;
  }
  return starts;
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
