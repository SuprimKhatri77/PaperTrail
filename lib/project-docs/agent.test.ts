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
