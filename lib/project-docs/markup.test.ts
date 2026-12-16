import { describe, expect, test } from "bun:test";

import {
  boldLeadIns,
  joinBrokenLines,
  type ListItem,
  type Paragraph,
  parseInline,
  parseReferences,
  parseText,
  plainText,
} from "./markup";

const plain = (text: string) => ({ text, bold: false, italic: false });
const bullet = (text: string, children: Paragraph[] = []): ListItem => ({
  marker: null,
  runs: [plain(text)],
  children,
});
const item = (marker: string, text: string, children: Paragraph[] = []): ListItem => ({
  marker,
  runs: [plain(text)],
  children,
});

describe("parseInline", () => {
  test("bold and italic marks", () => {
    expect(parseInline("**Context:** shops rely on *paper* tokens")).toEqual([
      { text: "Context:", bold: true, italic: false },
      plain(" shops rely on "),
      { text: "paper", bold: false, italic: true },
      plain(" tokens"),
    ]);
  });

  test("a mark without its pair stays as typed", () => {
    expect(parseInline("2 * 3 = 6 and **open")).toEqual([plain("2 * 3 = 6 and **open")]);
  });

  test("plain text drops the marks", () => {
    expect(plainText("**QueueUp** is *fast*")).toBe("QueueUp is fast");
  });
});

describe("parseText", () => {
  test("one line is one paragraph; blank lines only separate", () => {
    expect(parseText("First line.\n\n\nSecond line.")).toEqual([
      { kind: "paragraph", runs: [plain("First line.")] },
      { kind: "paragraph", runs: [plain("Second line.")] },
    ]);
  });

  test("bullets from typing and from Word", () => {
    const parsed = parseText("Key points:\n- one\n•\ttwo\n three\nAfter.");
    expect(parsed).toEqual([
      { kind: "paragraph", runs: [plain("Key points:")] },
      { kind: "bullets", items: [bullet("one"), bullet("two"), bullet("three")] },
      { kind: "paragraph", runs: [plain("After.")] },
    ]);
  });

  test("numbered items keep the student's marker", () => {
    expect(parseText("i. **Build** it\nii. Ship it")).toEqual([
      {
        kind: "numbered",
        items: [
          { marker: "i.", runs: [{ text: "Build", bold: true, italic: false }, plain(" it")], children: [] },
          { marker: "ii.", runs: [plain("Ship it")], children: [] },
        ],
      },
    ]);
  });

  test("a sentence that starts with initials is not a list item", () => {
    for (const line of [
      "A. P. J. Abdul Kalam inspired this work.",
      "R. Sharma et al. [3] proposed a model.",
      "a. B. Thapa wrote",
    ]) {
      expect(parseText(line)[0].kind).toBe("paragraph");
    }
    expect(parseText("a) first\nb) second")[0].kind).toBe("numbered");
  });

  test("a section number at the start is not a list item", () => {
    expect(parseText("1.2 Scope of the work")).toEqual([{ kind: "paragraph", runs: [plain("1.2 Scope of the work")] }]);
  });

  test('an empty bullet (the starter "- ") prints nothing', () => {
    expect(parseText("- ")).toEqual([]);
  });

  test("indented list lines are a sub-list of the item above", () => {
    const text =
      "1. Functional Requirements:\n\ti. Authentication\n\t\t- Sign in\n\t\t- Sign out\n\tii. Shops\n2. Non-Functional Requirements:";
    expect(parseText(text)).toEqual([
      {
        kind: "numbered",
        items: [
          item("1.", "Functional Requirements:", [
            {
              kind: "numbered",
              items: [
                item("i.", "Authentication", [{ kind: "bullets", items: [bullet("Sign in"), bullet("Sign out")] }]),
                item("ii.", "Shops"),
              ],
            },
          ]),
          item("2.", "Non-Functional Requirements:"),
        ],
      },
    ]);
  });

  test("an indented line without a marker goes on inside the item; one at the edge ends the list", () => {
    expect(parseText("1. Build it:\n  To develop a web app.\n2. Ship it\nAfter the list.")).toEqual([
      {
        kind: "numbered",
        items: [
          item("1.", "Build it:", [{ kind: "paragraph", runs: [plain("To develop a web app.")] }]),
          item("2.", "Ship it"),
        ],
      },
      { kind: "paragraph", runs: [plain("After the list.")] },
    ]);
  });

  test("a paragraph between item 1 and item 2 explains item 1 (the numbering goes on after it)", () => {
    expect(parseText("1. Build it:\nTo develop a web app.\nFor shops.\n2. Ship it\nAfter the list.")).toEqual([
      {
        kind: "numbered",
        items: [
          item("1.", "Build it:", [
            { kind: "paragraph", runs: [plain("To develop a web app.")] },
            { kind: "paragraph", runs: [plain("For shops.")] },
          ]),
          item("2.", "Ship it"),
        ],
      },
      { kind: "paragraph", runs: [plain("After the list.")] },
    ]);
    // Numbering that starts again is a new list, and the paragraph stays between them.
    expect(parseText("1. a\nBetween.\n1. b").map((paragraph) => paragraph.kind)).toEqual([
      "numbered",
      "paragraph",
      "numbered",
    ]);
  });

  test("a bullet list then a numbered one at the same depth are two lists", () => {
    expect(parseText("- a\n- b\n1. one").map((paragraph) => paragraph.kind)).toEqual(["bullets", "numbered"]);
  });

  test("an indented first line is still a list, and drafts without indents read as before", () => {
    expect(parseText("  - a\n- b")).toEqual([
      { kind: "bullets", items: [bullet("a")] },
      { kind: "bullets", items: [bullet("b")] },
    ]);
  });

  test("non-breaking spaces from Word become spaces", () => {
    expect(parseText("Queue Up")).toEqual([{ kind: "paragraph", runs: [plain("Queue Up")] }]);
  });
});

describe("parseReferences", () => {
  test("one per line, typed numbers taken off", () => {
    expect(parseReferences("[1] A. Author, *Book*, 2020.\n\n2. B. Author, Paper.\nC. Site")).toEqual([
      [plain("A. Author, "), { text: "Book", bold: false, italic: true }, plain(", 2020.")],
      [plain("B. Author, Paper.")],
      [plain("C. Site")],
    ]);
  });
});

describe("joinBrokenLines", () => {
  test("joins a sentence a PDF copy broke, keeps paragraphs and items", () => {
    const pasted =
      "Traditional queue management relies on\nphysical lines and paper\ntokens.\nNew paragraph.\n- an item\n- another";
    expect(joinBrokenLines(pasted)).toBe(
      "Traditional queue management relies on physical lines and paper tokens.\nNew paragraph.\n- an item\n- another",
    );
  });

  test("a full-width line runs on even before a capital; a short line without a stop is a heading", () => {
    const pasted = [
      "We thank the faculty members and the administrative staff of the",
      "Sample College of Technology for their support during the project and",
      "the many weeks of testing that followed.",
      "Hardware Requirements",
      "The development machine needs a modern processor and at least eight",
      "gigabytes of memory.",
    ].join("\n");
    expect(joinBrokenLines(pasted)).toBe(
      "We thank the faculty members and the administrative staff of the Sample College of Technology for their support during the project and the many weeks of testing that followed.\nHardware Requirements\nThe development machine needs a modern processor and at least eight gigabytes of memory.",
    );
  });

  test("the width rule doesn't join onto a list item, or text whose lines aren't a PDF's", () => {
    const typed = [
      "2. Students submit a request for a course they would like to take next term",
      "The admin approves each request after checking the timetable for any clashes",
      "and the seats that are left in the course this term (Figure 3.1)",
      "Owners see the queue on any device they have at hand, from phones to laptops",
    ].join("\n");
    expect(joinBrokenLines(typed).split("\n")[0]).toBe(
      "2. Students submit a request for a course they would like to take next term",
    );
  });

  test("a hyphen at the break joins the word", () => {
    expect(joinBrokenLines("multi-ten-\nant platform")).toBe("multi-tenant platform");
  });
});

describe("boldLeadIns", () => {
  test("bolds the words before a colon and short heading lines", () => {
    const text =
      "Hardware Requirements\n- Development Machine: Dual-Core CPU.\nF1. User Login: owners sign in.\n1. **Done:** already\nA sentence with a colon later on: not a lead.\nSee https://example.com: link";
    expect(boldLeadIns(text)).toBe(
      "**Hardware Requirements**\n- **Development Machine:** Dual-Core CPU.\n**F1. User Login:** owners sign in.\n1. **Done:** already\nA sentence with a colon later on: not a lead.\nSee https://example.com: link",
    );
  });
});
