import "server-only";

import { agentDiagramExamples, type AgentDiagramKind } from "./agent-diagrams";
import { agentParts, outline } from "./agent";
import type { ProjectDoc } from "./model";
import { universityOf } from "./universities";

/*
 * The "Write with AI" prompt (agent.ts explains the reply format). Built on the server only: it is what the AI
 * prompt tier sells, so the page gets it from /api/project-docs/prompt after the code is checked, never in its code.
 */

export function agentPrompt(doc: ProjectDoc): string {
  const university = universityOf(doc.details);
  const kind = doc.kind;
  const tense =
    kind === "proposal"
      ? 'It is a proposal: the system isn\'t built yet, so describe it in the future tense ("the system will …").'
      : kind === "internship"
        ? "It is an internship report: the internship is over, so describe the organization in the present tense and the work you did there in the past tense, in the first person (I)."
        : "It is the final report: the system is built, so describe the work done in the past tense and the system in the present tense.";
  // A heading that gets no writing is there for its number and place only: no "@@", so nothing is written under it.
  const lines = outline(doc);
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
    .map((line) =>
      line.part
        ? `@@ ${line.marker}${line.note ? `\n   (${line.note})` : ""}`
        : `   ${line.marker} (no text: ${line.note})`,
    )
    .join("\n");
  return `You are helping a student write the ${kind} for their ${university.name} ${university.programme} project. They will tell you about their project below. If they haven't yet, ask them what the project is (its topic, who uses it, what it does, and the technology if they know it), and wait for the answer before writing.

Then write the whole ${kind}, every part in the outline below, for their project. The student pastes your reply into Hernehoraa, which reads it by the format rules and lays it out in the university's format, so keep to those rules exactly.

## How to write it
- Formal academic English, in the third person ("the system", "this project"); no "I" or "we" outside the acknowledgement.
- ${tense}
- Make it about this project: its users, its features, its data, its technology. No filler that would fit any project.
- Write the way a careful student writes, not the way a chatbot does: plain, specific words, and sentences of different lengths. None of the stock phrases ("in today's fast-paced world", "delve", "seamless", "robust", "leverage", "plays a crucial role", "a testament to"), no paragraph opening with "Moreover", "Furthermore" or "Additionally", and no strings of three adjectives. Don't use em dashes (—): a comma, a colon or a new sentence does it.
- Placeholders in square brackets only for facts from outside the project that you can't know: survey results, the people's names, the college, e.g. [number of users surveyed]. Decide what is the project's own to decide (response times, how many weeks a phase takes, how many test users) and write sensible values. Costs in a budget are realistic estimates in NPR.
- Don't ask for the students', supervisor's or college's names: the student fills those in Hernehoraa.
- No citations and no references: the student adds real sources in Hernehoraa. Don't write [1] or (Author, Year) in the text. Name an existing system only when it is well known and you are sure it exists; otherwise describe it by its kind.
- ${diagramsRule}
- Each part: one to three paragraphs (about 80 to 250 words), unless its note says otherwise. Bullets where the note asks for them.

## Format rules
- Reply with one code block (\`\`\`text … \`\`\`) holding the whole ${kind}, and nothing else after it.
- Start each part on its own line with "@@ ", then its number and title exactly as in the outline, e.g. "@@ ${exampleMarker(doc)}". Keep the outline's order and write every part that starts with "@@" in the outline; the lines without it are only there to show where things are.
- Under that line, the part's text: one paragraph per line, with a blank line between paragraphs.
- A bullet line starts with "- ". A numbered line starts with "1. ", "2. ", … You may use **bold** and *italic*. Nothing else: no "#" headings, no sub-headings of your own, no code blocks, no \`inline code\` (codes, IDs and file names as plain text), no horizontal rules.
- A table: under its "@@ Table …" line, one row per line with " | " between the cells, the header row first, with the columns given (name placeholder columns such as "System A" after real systems).${diagramFormat}
- If you can't fit everything in one reply, stop at the end of a part and write "@@ continue" as the last line. When the student says "continue", write the parts after it in a new code block, in the same format.

## Outline
${outlineText}

## The student's project
`;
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
