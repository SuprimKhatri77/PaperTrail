import { agentParts, emptyParts, type Part } from "./agent";
import { demoProject } from "./agent-demo-text";
import type { ProjectDoc } from "./model";
import { universityOf } from "./universities";

/*
 * A stand-in for an agent on the site, before there is an AI provider: it knows a fixed set of commands and one
 * project (agent-demo-text.ts), and answers the way a provider's agent would, in the same "@@" reply format as the
 * copy-prompt flow (agent.ts). The chat streams the reply and fills each part as it finishes, so swapping in a real
 * provider replaces only this file.
 */

/** What the chat offers as one-tap commands. */
export const demoCommands = [
  "Write a first draft. My project is a queue management system for a hospital OPD.",
  "Write the abstract",
  "Make the abstract shorter",
  "Write the objectives",
  "Fill in the budget table",
  "What's still left to write?",
] as const;

/** The agent's answer to one message. */
export type DemoTurn = {
  /** What it says first. */
  say: string;
  /** The parts it writes, in the "@@" format; "" when it only talks. */
  reply: string;
  /** Whether it may write over the student's own text: only when they asked for that part by name. */
  overwrite: boolean;
  /** Parts it has no text for (headings the student added or renamed), by their marker. */
  skipped: string[];
};

const say = (text: string): DemoTurn => ({ say: text, reply: "", overwrite: false, skipped: [] });

const can = [
  "In this demo I can:",
  "- write a first draft of every part, for a hospital queue management system",
  "- write or shorten the abstract",
  "- write the objectives",
  "- fill in the budget table",
  "- tell you what's still left to write",
].join("\n");

/** The agent's answer to `message`, for the draft as it is now. */
export function demoTurn(doc: ProjectDoc, message: string): DemoTurn {
  const text = message.toLowerCase();
  const parts = agentParts(doc);
  const { short, programme } = universityOf(doc.details);
  const name = `${short} ${programme} ${doc.kind}`;

  if (/\b(left|missing|remain|empty|progress|still to)\b/.test(text)) {
    const empty = emptyParts(doc);
    if (empty.length === 0) return say(`Every part I can write in this ${doc.kind} has text in it. Nothing left!`);
    const shown = empty.slice(0, 8).map((part) => `- ${label(part)}`);
    const more = empty.length > 8 ? [`- and ${empty.length - 8} more`] : [];
    return say(
      [
        `${empty.length} of the ${parts.length} parts I write are still empty:`,
        ...shown,
        ...more,
        "Ask me for a first draft and I'll fill them, leaving what you've written alone.",
      ].join("\n"),
    );
  }

  if (/\babstract\b/.test(text)) {
    const part = parts.find((each) => each.kind === "abstract");
    if (!part)
      return say(`This ${name} has no abstract: its guidelines don't ask for one in a proposal, so I left it out.`);
    const shorter = /\b(short|shorter|shorten|cut|trim|brief)\b/.test(text);
    return {
      say: shorter
        ? "Here's the abstract cut to about 90 words: the problem, what QueueEase does and the outcome."
        : "Here's the abstract: the problem, what QueueEase does, how it's built and what it delivers.",
      reply: reply([part], () => (shorter ? demoProject.abstractShort : demoProject.abstract)),
      overwrite: true,
      skipped: [],
    };
  }

  if (/\bobjectives?\b/.test(text)) {
    const objectives = parts.filter((part) => part.kind === "text" && /objectives$/i.test(part.title ?? ""));
    if (objectives.length === 0) return say(`This ${name} has no objectives heading to write in.`);
    return {
      say: "Here are the objectives, each one something QueueEase does that can be checked at the end.",
      reply: reply(objectives, valueOf),
      overwrite: true,
      skipped: [],
    };
  }

  if (/\b(budget|cost|costs)\b/.test(text)) {
    const tables = parts.filter((part) => part.kind === "table" && /^estimated (budget|cost)$/i.test(part.title ?? ""));
    if (tables.length === 0) return say(`This ${name} has no budget table.`);
    return {
      say: "Here's the budget, in NPR, with estimates a student project can defend. Check the prices before you submit.",
      reply: reply(tables, valueOf),
      overwrite: true,
      skipped: [],
    };
  }

  if (/\b(queue|token|hospital|opd|patients?)\b/.test(text)) {
    const known = parts.filter((part) => valueOf(part) !== null);
    const skipped = parts.filter((part) => valueOf(part) === null).map(label);
    return {
      say: `Here's a first draft of QueueEase, part by part in your ${name}'s outline. I'll leave anything you've already written alone.`,
      reply: reply(known, valueOf),
      overwrite: false,
      skipped,
    };
  }

  if (/\b(draft|write|everything|whole|all)\b/.test(text))
    return say(
      [
        "Happy to. What's your project about: who uses it, what it does and how it's built?",
        "(This demo knows one project. Try: “It's a queue management system for a hospital OPD.”)",
      ].join("\n"),
    );

  if (/^\s*(hi|hello|hey|namaste)\b/.test(text)) return say(`Hi! I write a first draft into this ${name}.\n${can}`);

  return say(`I can't do that one yet: I'm a demo with a fixed set of commands.\n${can}`);
}

/** How the chat names a part: "the abstract", "1.2 Problem Statement". */
export function label(part: Part) {
  return part.kind === "text" || part.kind === "table" || part.kind === "diagram" ? part.marker : `the ${part.kind}`;
}

/** The canned text for a part, or null when the demo has none (a heading the student added or renamed). */
function valueOf(part: Part): string | string[][] | null {
  switch (part.kind) {
    case "title":
      return demoProject.title;
    case "abstract":
    case "acknowledgement":
    case "abbreviations":
      return demoProject[part.kind];
    case "table": {
      const rows = demoProject.tables[part.title ?? ""];
      return rows ? [part.header ?? [], ...rows] : null;
    }
    case "text": {
      const title = part.title ?? "";
      const lead = /lead-in/i.test(part.hint) ? demoProject.leads[title] : undefined;
      return lead ?? demoProject.texts[title] ?? demoProject.leads[title] ?? null;
    }
    case "diagram":
      return part.diagram ? demoProject.diagrams[part.diagram] : null;
  }
}

/** The reply text for `parts`: each under its "@@" line, a blank line between paragraphs, tables as " | " rows. */
function reply(parts: Part[], value: (part: Part) => string | string[][] | null): string {
  return parts
    .flatMap((part) => {
      const body = value(part);
      if (body === null) return [];
      const lines = typeof body === "string" ? body.split("\n") : body.map((row) => row.join(" | "));
      // Paragraphs a blank line apart; a table's rows and a diagram's lines one under the other.
      const gap = typeof body === "string" && part.kind !== "diagram" ? "\n\n" : "\n";
      return [`@@ ${part.marker}\n${lines.join(gap)}\n`];
    })
    .join("\n");
}

/** How long a provider takes before its first word, in milliseconds. */
export function demoFirstWord(random: () => number = Math.random) {
  return 450 + random() * 450;
}

/**
 * The reply cut into the pieces a provider streams: a word or a few at a time, with how long to wait before each.
 * About 150 words a second, a little uneven, with a pause at the start of each part.
 */
export function* demoStream(
  text: string,
  random: () => number = Math.random,
): Generator<{ text: string; wait: number }> {
  const tokens = text.match(/\s*\S+/g) ?? [];
  let index = 0;
  while (index < tokens.length) {
    const take = 2 + Math.floor(random() * 3);
    const piece = tokens.slice(index, index + take).join("");
    index += take;
    const opensPart = /(^|\n)@@/.test(piece);
    yield { text: piece, wait: opensPart ? 180 + random() * 160 : 10 + random() * 16 };
  }
  const rest = text.match(/\s*$/)?.[0] ?? "";
  if (rest) yield { text: rest, wait: 0 };
}
