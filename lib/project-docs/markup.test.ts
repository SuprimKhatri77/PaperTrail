import { describe, expect, test } from "bun:test";

import { joinBrokenLines, parseInline, parseReferences, parseText, plainText, toggleMark } from "./markup";

const plain = (text: string) => ({ text, bold: false, italic: false });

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
      { kind: "bullets", items: [[plain("one")], [plain("two")], [plain("three")]] },
      { kind: "paragraph", runs: [plain("After.")] },
    ]);
  });

  test("numbered items keep the student's marker", () => {
    expect(parseText("i. **Build** it\nii. Ship it")).toEqual([
      {
        kind: "numbered",
        items: [
          { marker: "i.", runs: [{ text: "Build", bold: true, italic: false }, plain(" it")] },
          { marker: "ii.", runs: [plain("Ship it")] },
        ],
      },
    ]);
  });

  test("a sentence that starts with initials is not a list item", () => {
    for (const line of ["A. P. J. Abdul Kalam inspired this work.", "R. Sharma et al. [3] proposed a model.", "a. B. Thapa wrote"]) {
      expect(parseText(line)[0].kind).toBe("paragraph");
    }
    expect(parseText("a) first\nb) second")[0].kind).toBe("numbered");
  });

  test("a section number at the start is not a list item", () => {
    expect(parseText("1.2 Scope of the work")).toEqual([{ kind: "paragraph", runs: [plain("1.2 Scope of the work")] }]);
  });

  test("an empty bullet (the starter \"- \") prints nothing", () => {
    expect(parseText("- ")).toEqual([]);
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
    const pasted = "Traditional queue management relies on\nphysical lines and paper\ntokens.\nNew paragraph.\n- an item\n- another";
    expect(joinBrokenLines(pasted)).toBe(
      "Traditional queue management relies on physical lines and paper tokens.\nNew paragraph.\n- an item\n- another",
    );
  });

  test("a hyphen at the break joins the word", () => {
    expect(joinBrokenLines("multi-ten-\nant platform")).toBe("multi-tenant platform");
  });
});

describe("toggleMark", () => {
  test("wraps a selection, keeping a double-click's trailing space outside", () => {
    expect(toggleMark("make this bold", 5, 10, "**")).toEqual({ text: "make **this** bold", start: 7, end: 11 });
  });

  test("takes the mark off again", () => {
    expect(toggleMark("make **this** bold", 7, 11, "**")).toEqual({ text: "make this bold", start: 5, end: 9 });
  });

  test("italic inside bold makes both, and each comes off on its own", () => {
    expect(toggleMark("**word**", 2, 6, "*").text).toBe("***word***");
    expect(parseInline("***word***")).toEqual([{ text: "word", bold: true, italic: true }]);
    expect(toggleMark("***word***", 3, 7, "*").text).toBe("**word**");
    expect(toggleMark("***word***", 3, 7, "**").text).toBe("*word*");
  });
});
