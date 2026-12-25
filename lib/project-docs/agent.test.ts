import { describe, expect, test } from "bun:test";

import { agentParts, applyFills, matchReply, parseReply } from "./agent";
import { agentPrompt } from "./agent-prompt";
import { findGaps } from "./checks";
import type { ProjectDoc, Section, TableBlock } from "./model";
import { defaultDetails, newDoc } from "./outlines";

const proposal = () => newDoc("proposal", "guidelines", defaultDetails("proposal", "pu"));
const report = () => newDoc("report", "guidelines", defaultDetails("report", "tu-bca"));

function sectionTitled(sections: Section[], title: string): Section {
  for (const section of sections) {
    if (section.title === title) return section;
    const found = section.children.length ? sectionTitled(section.children, title) : null;
    if (found) return found;
  }
  return null as never;
}
const tableOf = (doc: ProjectDoc, title: string) =>
  sectionTitled(doc.sections, title).blocks.find((block) => block.type === "table") as TableBlock;

describe("agentPrompt", () => {
  test("lists every part to write with its number, and the format rules", () => {
    const doc = proposal();
    const prompt = agentPrompt(doc);
    expect(prompt).toContain("Pokhara University BCA project");
    expect(prompt).toContain("@@ title");
    expect(prompt).toContain("@@ 6.1 Functional Requirements");
    expect(prompt).toContain("@@ Table 8.1 Estimated Budget");
    expect(prompt).toContain("Item | Description | Cost (NPR)");
    // The references get no "@@": nothing is written there. A diagram is written under its figure's line.
    expect(prompt).toContain("   7.1 ER Diagram (no text: Only its diagram below.)");
    expect(prompt).toContain("@@ Figure 7.1 Entity Relationship Diagram");
    expect(prompt).not.toContain("@@ 11 References");
    expect(prompt).toContain('"@@ continue"');
  });

  test("a figure drawn in Hernehoraa isn't the AI's to write, but the text beside it says what it shows", () => {
    const prompt = agentPrompt(newDoc("report", "guidelines", defaultDetails("report", "pu")));
    expect(prompt).toContain(
      "Figure 4.1 System Architecture is drawn in Hernehoraa: say what it shows (the parts and how they connect)",
    );
    expect(prompt).not.toContain("@@ Figure 4.1 System Architecture");
    // A diagram the AI writes gets no such note.
    expect(prompt).not.toContain("Entity Relationship Diagram is drawn in Hernehoraa");
    expect(prompt).toContain("eSewa or Khalti");
  });

  test("holds none of the student's own details", () => {
    const doc = proposal();
    doc.details.college = "Everest College of Management";
    doc.details.students = [{ id: "s1", name: "Asha Gurung", regNo: "2020-1-01-0001", rollNo: "17" }];
    doc.details.supervisor = "Ram Bahadur";
    const prompt = agentPrompt(doc);
    for (const detail of ["Everest", "Asha", "2020-1-01", "Ram Bahadur"]) expect(prompt).not.toContain(detail);
  });

  test("a report asks for the front pages too; a Tribhuvan proposal has no abstract to write", () => {
    expect(
      agentParts(report())
        .map((part) => part.kind)
        .slice(0, 4),
    ).toEqual(["title", "abstract", "acknowledgement", "abbreviations"]);
    expect(agentParts(proposal()).some((part) => part.kind === "abstract")).toBe(true);
    const tribhuvan = newDoc("proposal", "guidelines", defaultDetails("proposal", "tu-bca"));
    expect(agentParts(tribhuvan).some((part) => part.kind === "abstract")).toBe(false);
  });
  test("asks how the student wants it before writing, and marks where each reply starts chapter by chapter", () => {
    const prompt = agentPrompt(proposal());
    expect(prompt).toContain('First only ask, in plain words, with no code block and no "@@" lines:');
    expect(prompt).toContain("2. How they want the proposal:");
    expect(prompt).toContain("Chapter by chapter (recommended): 2 replies");
    expect(prompt).toContain("== Reply 1 of 2 ==\n@@ title");
    expect(prompt).toContain("== Reply 2 of 2 ==\n@@ 6 Requirements");
    // A report goes a chapter or two a reply, the front parts with the first chapter.
    const long = agentPrompt(report()).split("## Outline")[1];
    const replies = [...long.matchAll(/^== Reply (\d+) of (\d+) ==$/gm)];
    expect(replies.length).toBeGreaterThan(3);
    expect(replies.map((reply) => Number(reply[1]))).toEqual(replies.map((_, index) => index + 1));
    expect(replies.every((reply) => Number(reply[2]) === replies.length)).toBe(true);
    expect(long.indexOf("== Reply 2 of")).toBeGreaterThan(long.indexOf("@@ 1.5 Report Organization"));
    expect(long.indexOf("== Reply 2 of")).toBeLessThan(long.indexOf("@@ 2 Background Study and Literature Review"));
    const internship = agentPrompt(newDoc("internship", "guidelines", defaultDetails("internship", "pu")));
    expect(internship).toContain("write the internship report for their Pokhara University BCA project");
  });

  test("gives each part its words: its outline's, a lead-in's, or the kind's for a part the outline doesn't have", () => {
    const doc = proposal();
    sectionTitled(doc.sections, "Aim and Scope").title = "Project Scope";
    const prompt = agentPrompt(doc);
    expect(prompt).toContain("@@ 1 Introduction\n   (250-400 words. Introduce the topic");
    expect(prompt).toContain("@@ 4 Study of Previous Systems\n   (400-600 words.");
    expect(prompt).toContain("@@ 6 Requirements\n   (30-70 words. Short lead-in;");
    expect(prompt).toContain("@@ 2 Project Scope\n   (150-250 words.");
    // Tables and diagrams are sized by their own notes.
    expect(prompt).toContain("@@ Table 8.1 Estimated Budget\n   (A table with these columns");
    expect(prompt).not.toContain("80 to 250 words");
    // A heading with more than a lead-in to write isn't told it's short.
    const pokhara = agentPrompt(newDoc("report", "guidelines", defaultDetails("report", "pu")));
    expect(pokhara).toContain("@@ 7.1 Conclusion\n   (120-200 words. What the project achieved.)");
    expect(pokhara).toContain("@@ 2 Survey of Technologies\n   (800-1200 words.");
    expect(pokhara).toContain("@@ 1.3 Purpose, Scope and Applicability\n   (30-70 words. A short lead-in:");
  });

  test("the proposal's prompt still fits in a link that opens the agent with it", () => {
    expect(encodeURIComponent(agentPrompt(proposal())).length).toBeLessThan(14_000 - "https://claude.ai/new?q=".length);
  });
});

describe("parseReply", () => {
  test("reads only the code blocks when there are any, across several pasted replies", () => {
    const reply = [
      "Sure! Here is your proposal:",
      "```text",
      "@@ title",
      "Hospital Queue System",
      "@@ 1 Introduction",
      "First paragraph.",
      "```",
      "Let me know if you want changes.",
      "```",
      "@@ 2 Aim and Scope",
      "Scope text.",
      "```",
    ].join("\n");
    expect(parseReply(reply)).toEqual([
      { marker: "title", body: "Hospital Queue System" },
      { marker: "1 Introduction", body: "First paragraph." },
      { marker: "2 Aim and Scope", body: "Scope text." },
    ]);
  });

  test("a chapter-by-chapter conversation pasted whole: the questions are left out, each reply's parts fill", () => {
    const replies = [
      "Before I start, two questions:",
      "1. What is your project about, who uses it and what does it do?",
      "2. Do you want the proposal chapter by chapter (recommended) or all in one reply?",
      "continue with chapter by chapter. It's a hostel management system.",
      "Here is reply 1 of 2:",
      "```text",
      "@@ title",
      "Hostel Mate",
      "@@ 1 Introduction",
      "Hostels in Pokhara keep their rooms in paper registers.",
      "@@ continue",
      "```",
      'Type "continue" for the next part.',
      "continue",
      "```text",
      "@@ 6.1 Functional Requirements",
      "- The warden allots a room to a student.",
      "@@ 10 Conclusion",
      "Hostel Mate replaces the register.",
      "```",
    ];
    const expected = ["title", "1 Introduction", "6.1 Functional Requirements", "10 Conclusion"];
    const fenced = matchReply(proposal(), replies.join("\n"));
    expect(fenced.fills.map((fill) => fill.part.marker)).toEqual(expected);
    expect(fenced.unplaced).toEqual([]);
    // Copied as the chat shows it, without the fences: the questions come before any part, the chat between replies
    // falls under "@@ continue", which fills nothing.
    const bare = matchReply(proposal(), replies.filter((line) => !line.startsWith("```")).join("\n"));
    expect(bare.fills.map((fill) => fill.part.marker)).toEqual(expected);
    expect(bare.fills.map((fill) => fill.value)).toEqual(fenced.fills.map((fill) => fill.value));
    expect(bare.unplaced).toEqual([]);
  });

  test("a code block cut off before its closing fence still counts, and so does a reply with no fences", () => {
    expect(parseReply("```\n@@ title\nA\n@@ 1 Introduction\nCut off mid-")).toHaveLength(2);
    expect(parseReply("@@ title\nA")).toEqual([{ marker: "title", body: "A" }]);
  });

  test("marker lines dressed up as headings or bold still count", () => {
    expect(parseReply("## @@ 1 Introduction\nx\n**@@ 2 Aim and Scope**\ny").map((part) => part.marker)).toEqual([
      "1 Introduction",
      "2 Aim and Scope",
    ]);
  });
});

describe("matchReply", () => {
  test("finds parts by number, by title when renumbered, and says what it couldn't place or didn't get", () => {
    const doc = proposal();
    const { fills, unplaced, missing } = matchReply(
      doc,
      [
        "@@ Title",
        "**Title: Smart Queue: A Hospital OPD Queue System**",
        "@@ 1. Introduction",
        "Intro.",
        "@@ Chapter 6.1: Functional Requirement",
        "- Register patients",
        "@@ 9.2 Non-Functional Requirements",
        "Fast.",
        "@@ 12 Future Work",
        "Something the outline doesn't have.",
        "@@ continue",
      ].join("\n"),
    );
    expect(fills.map((fill) => fill.part.marker)).toEqual([
      "title",
      "1 Introduction",
      "6.1 Functional Requirements",
      "6.2 Non-Functional Requirements",
    ]);
    expect(fills[0].value).toBe("Smart Queue: A Hospital OPD Queue System");
    expect(unplaced).toEqual(["12 Future Work"]);
    expect(missing.map((part) => part.marker)).toContain("2 Aim and Scope");
  });

  test("a reply marker the agent copied from the prompt's outline isn't text", () => {
    const [fill] = matchReply(
      proposal(),
      "@@ 1 Introduction\nIntro.\n== Reply 2 of 2 ==\n@@ 6.1 Functional Requirements",
    ).fills;
    expect(fill.value).toBe("Intro.");
  });

  test("text keeps its lists and marks, loses blank lines, rules and headings of its own", () => {
    const doc = proposal();
    const [fill] = matchReply(
      doc,
      "@@ 3 Objectives\n\n- To **register** patients\n\n- To call the *next* one\n---\n### Extra\nDone.",
    ).fills;
    expect(fill.value).toBe("- To **register** patients\n- To call the *next* one\n**Extra**\nDone.");
  });

  test("a table keeps the draft's columns, fitting rows that have more or fewer cells", () => {
    const doc = proposal();
    const [fill] = matchReply(
      doc,
      [
        "@@ Table 8.1 Estimated Budget",
        "| Item | Description | Cost |",
        "|---|---|---|",
        "| Laptop | Development | 80,000 |",
        "| Hosting | One year | 6,000 | shared |",
        "| Domain |",
      ].join("\n"),
    ).fills;
    expect(fill.value).toEqual([
      ["Item", "Description", "Cost"],
      ["Laptop", "Development", "80,000"],
      ["Hosting", "One year", "6,000, shared"],
      ["Domain", "", ""],
    ]);
  });

  test("inline code loses its backticks, in text and in table cells", () => {
    const doc = proposal();
    const [text, table] = matchReply(
      doc,
      [
        "@@ 2 Aim and Scope",
        "- A reference number such as `BKC/082/083/1` on each form, kept in `forms`.",
        "@@ Table 8.1 Estimated Budget",
        "Item | Description | Cost (NPR)",
        "Domain | A `.com` or `.edu.np` domain | 2,000",
      ].join("\n"),
    ).fills;
    expect(text.value).toBe("- A reference number such as BKC/082/083/1 on each form, kept in forms.");
    expect(table.value).toEqual([
      ["Item", "Description", "Cost (NPR)"],
      ["Domain", "A .com or .edu.np domain", "2,000"],
    ]);
  });

  test("a budget's Total row is added up again, unless a cost isn't a plain number", () => {
    const doc = proposal();
    const budget = (rows: string[]) =>
      matchReply(doc, ["@@ Table 8.1 Estimated Budget", "Item | Description | Cost (NPR)", ...rows].join("\n")).fills[0]
        .value as string[][];
    expect(budget(["Domain | One year | 1,500", "Hosting | Rs. 3,000 | NPR 3,000", "**Total** | | 4,000"])).toEqual([
      ["Item", "Description", "Cost (NPR)"],
      ["Domain", "One year", "1,500"],
      ["Hosting", "Rs. 3,000", "NPR 3,000"],
      ["**Total**", "", "4,500"],
    ]);
    expect(
      budget(["Domain | One year | 1,500", "Hosting | Monthly | 500 per month", "Total | | 2,000"]).at(-1),
    ).toEqual(["Total", "", "2,000"]);
    expect(agentPrompt(doc)).toContain('Cost (NPR). 3 to 8 rows, then a last row "Total" with the sum of the costs.');
    expect(agentPrompt(doc)).toContain("Priority | Requirement | Category | Status. 3 to 8 rows.");
  });

  test("a part written again (after continue) takes the later one; the student's own text shows as replaced", () => {
    const doc = proposal();
    sectionTitled(doc.sections, "Introduction").blocks[0] = { id: "intro", type: "text", text: "Mine." };
    const { fills } = matchReply(doc, "@@ 1 Introduction\nOld.\n@@ 1 Introduction\nNew.\n@@ 2 Aim and Scope\nScope.");
    expect(fills.map((fill) => [fill.value, fill.state])).toEqual([
      ["New.", "replaces"],
      ["Scope.", "new"],
    ]);
  });

  test("an objectives list started with an empty bullet counts as empty", () => {
    const doc = proposal();
    expect(matchReply(doc, "@@ 3 Objectives\n- To do it").fills[0].state).toBe("new");
  });
});

describe("applyFills", () => {
  test("puts each part in its place, and the gaps it closes are gone", () => {
    const doc = report();
    const before = findGaps(doc).length;
    const { fills } = matchReply(
      doc,
      [
        "@@ title",
        "Smart Queue",
        "@@ abstract",
        "An abstract.",
        "@@ acknowledgement",
        "Thanks.",
        "@@ abbreviations",
        "OPD: Outpatient Department",
        "@@ 1.1 Introduction",
        "Intro.",
        "@@ Table 2.1 Comparison of Similar Systems",
        "Feature | Hospital A | Hospital B | This Project",
        "SMS | No | Yes | Yes",
      ].join("\n"),
    );
    const next = applyFills(doc, fills);
    expect(next.details.title).toBe("Smart Queue");
    expect([next.abstract, next.acknowledgement, next.abbreviations]).toEqual([
      "An abstract.",
      "Thanks.",
      "OPD: Outpatient Department",
    ]);
    expect(sectionTitled(next.sections, "Introduction").children[0].blocks[0]).toMatchObject({ text: "Intro." });
    // The agent named the compared systems: its header stays.
    expect(tableOf(next, "Literature Review").rows).toEqual([
      ["Feature", "Hospital A", "Hospital B", "This Project"],
      ["SMS", "No", "Yes", "Yes"],
    ]);
    expect(findGaps(next).length).toBeLessThan(before);
    // The rest of the draft is as it was.
    expect(next.details.college).toBe(doc.details.college);
    expect(applyFills(doc, [])).toEqual(doc);
  });
});
