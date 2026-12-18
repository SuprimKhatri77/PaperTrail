import { describe, expect, test } from "bun:test";

import {
  agentParts,
  applyFills,
  drawFills,
  type Fill,
  matchReply,
  parseReply,
  replyReader,
  revertFills,
} from "./agent";
import { demoCommands, demoStream, demoTurn } from "./agent-demo";
import { defaultDetails, newDoc } from "./outlines";
import { universityKeys } from "./universities";

const docs = universityKeys.flatMap((university) =>
  (["proposal", "report"] as const).map((kind) => newDoc(kind, "guidelines", defaultDetails(kind, university))),
);

/** The fills with their diagrams drawn, as the browser draws them (here, as a stand-in drawing). */
const drawn = async (fills: Fill[]) =>
  (await drawFills(fills, async () => ({ elements: [], svg: "<svg/>", width: 100, height: 80 }))).fills;

/** The reply streamed in pieces, each finished part matched as the chat does. */
function streamed(reply: string) {
  const reader = replyReader();
  const parts: string[] = [];
  for (const piece of demoStream(reply)) parts.push(...reader.push(piece.text));
  parts.push(...reader.end());
  return parts;
}

describe("the demo agent", () => {
  test("its first draft fills every part of every format, and nothing is left over", () => {
    for (const doc of docs) {
      const turn = demoTurn(doc, demoCommands[0]);
      expect(turn.skipped).toEqual([]);
      const { fills, unplaced, missing } = matchReply(doc, turn.reply);
      expect(unplaced).toEqual([]);
      expect(missing.map((part) => part.marker)).toEqual([]);
      expect(fills.length).toBe(agentParts(doc).length);
      for (const fill of fills) {
        if (typeof fill.value === "string") expect(fill.value).not.toMatch(/—|–|^@@/m);
        else if (Array.isArray(fill.value))
          expect(fill.value.every((row) => row.length === (fill.part.header ?? []).length)).toBe(true);
        else expect(fill.about).toBeTruthy();
      }
    }
  });

  test("streamed in pieces, it reads the same parts as the whole reply", () => {
    const doc = docs[3];
    const reply = demoTurn(doc, demoCommands[0]).reply;
    const parts = streamed(reply);
    expect(parts.map((part) => parseReply(part)[0])).toEqual(parseReply(reply));
  });

  test("a lead-in gets its short text, the part below it the full one", () => {
    const doc = newDoc("report", "guidelines", defaultDetails("report", "tu-bca"));
    const intro = matchReply(doc, demoTurn(doc, demoCommands[0]).reply).fills.filter(
      (fill) => fill.part.title === "Introduction",
    );
    expect(intro).toHaveLength(2);
    expect((intro[0].value as string).length).toBeLessThan((intro[1].value as string).length);
  });

  test("asks about the project first, and answers what it can't do with what it can", () => {
    const doc = docs[0];
    expect(demoTurn(doc, "write my whole draft").reply).toBe("");
    expect(demoTurn(doc, "write my whole draft").say).toContain("What's your project about");
    expect(demoTurn(doc, "translate it to Nepali").say).toContain("In this demo I can");
  });

  test("one part on request, written over the student's own text; none where the format has no such part", () => {
    const doc = docs[0];
    const abstract = demoTurn(doc, "Make the abstract shorter");
    expect(abstract.overwrite).toBe(true);
    const [fill] = matchReply(doc, abstract.reply).fills;
    expect(fill.part.kind).toBe("abstract");
    expect((fill.value as string).split(/\s+/).length).toBeLessThan(110);
    const budget = matchReply(doc, demoTurn(doc, "Fill in the budget table").reply).fills;
    expect(budget.map((each) => each.part.kind)).toEqual(["table"]);

    const tuProposal = newDoc("proposal", "guidelines", defaultDetails("proposal", "tu-bca"));
    expect(demoTurn(tuProposal, "Write the abstract").reply).toBe("");
    const puReport = newDoc("report", "guidelines", defaultDetails("report", "pu"));
    expect(demoTurn(puReport, "Fill in the budget table").reply).toBe("");
  });

  test("what's left lists the empty parts, and nothing once all are filled", async () => {
    const doc = docs[0];
    expect(demoTurn(doc, "What's still left to write?").say).toMatch(/^\d+ of the \d+ parts I write are still empty/);
    const filled = applyFills(doc, await drawn(matchReply(doc, demoTurn(doc, demoCommands[0]).reply).fills));
    expect(demoTurn(filled, "What's still left to write?").say).toContain("Nothing left");
  });
});

describe("revertFills", () => {
  test("puts back what was there, except parts changed since", async () => {
    const doc = newDoc("proposal", "guidelines", defaultDetails("proposal", "pu"));
    doc.details.title = "My own title";
    const fills = await drawn(matchReply(doc, demoTurn(doc, demoCommands[0]).reply).fills);
    const filled = applyFills(doc, fills);
    expect(filled.details.title).not.toBe("My own title");
    const edited = { ...filled, abstract: "Changed by the student" };
    const { doc: back, kept } = revertFills(edited, fills);
    expect(kept).toBe(1);
    expect(back.details.title).toBe("My own title");
    expect(back.abstract).toBe("Changed by the student");
    expect(revertFills(back, fills).doc.sections).toEqual(doc.sections);
  });
});
