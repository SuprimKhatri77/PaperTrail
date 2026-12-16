import { describe, expect, test } from "bun:test";

import { parseText, plainText } from "./markup";
import {
  docToMarkup,
  joinWrappedReferences,
  listMarker,
  listStyleOf,
  looksLikePdfText,
  markupToDoc,
  type RichNode,
} from "./rich";

const roundTrip = (text: string) => docToMarkup(markupToDoc(text));

describe("markup ↔ editor document", () => {
  test("paragraphs, marks and lists come back as written", () => {
    const text = "**Context:** shops rely on *paper* tokens.\n- one\n- ***two***\nBetween.\n1. first\n2. second";
    expect(roundTrip(text)).toBe(text);
  });

  test("lists that touch become one list, the first one's kind (they show one style anyway)", () => {
    expect(roundTrip("- one\n- two\n1. first\n2. second")).toBe("- one\n- two\n- first\n- second");
    expect(roundTrip("3. a\n- b\n  - c\n  1. d")).toBe("3. a\n4. b\n  - c\n  - d");
  });

  test("nested lists and paragraphs inside an item", () => {
    const text =
      "1. Functional Requirements:\n  Functional requirements describe what the system does.\n  i. Authentication\n    - Sign in\n  ii. Shops\n2. Non-Functional";
    expect(roundTrip(text)).toBe(text);
  });

  test("tabs from a paste become two-space indents, markers renumber in order", () => {
    expect(roundTrip("i. a\n\ti. b\n\tiii. c\nv. d")).toBe("i. a\n  i. b\n  ii. c\nii. d");
  });

  test("the outline's empty starter bullet survives; an empty text is one empty paragraph", () => {
    expect(markupToDoc("- ").content).toEqual([
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
    ]);
    expect(roundTrip("- ")).toBe("- ");
    expect(markupToDoc("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    expect(roundTrip("")).toBe("");
  });

  test("a line break inside a paragraph is a new paragraph; spaces stay outside marks", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: " Bold ", marks: [{ type: "bold" as const }] },
            { type: "text", text: "word" },
            { type: "hardBreak" },
            { type: "text", text: "next" },
          ],
        },
        { type: "paragraph" },
        {
          type: "orderedList",
          attrs: { start: 3, type: "a", suffix: ")" },
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }] }],
        },
      ],
    };
    expect(docToMarkup(doc)).toBe("**Bold** word\nnext\nc) x");
  });
});

describe("what the student typed stays as typed (review findings)", () => {
  const doc = (...content: RichNode[]): RichNode => ({ type: "doc", content });
  const text = (value: string, bold = false): RichNode =>
    bold ? { type: "text", text: value, marks: [{ type: "bold" }] } : { type: "text", text: value };
  const para = (...content: RichNode[]): RichNode => ({ type: "paragraph", content });
  const item = (...content: RichNode[]): RichNode => ({ type: "listItem", content });

  test("an empty numbered item (Enter in a list) stays an item and prints nothing", () => {
    const saved = docToMarkup(
      doc({
        type: "orderedList",
        attrs: { start: 1, type: "1" },
        content: [item(para(text("a"))), item({ type: "paragraph" }), item(para(text("c")))],
      }),
    );
    expect(saved).toBe("1. a\n2. \n3. c");
    expect(docToMarkup(markupToDoc(saved))).toBe(saved);
    expect(parseText(saved)).toEqual([
      {
        kind: "numbered",
        items: [
          { marker: "1.", runs: [{ text: "a", bold: false, italic: false }], children: [] },
          { marker: "3.", runs: [{ text: "c", bold: false, italic: false }], children: [] },
        ],
      },
    ]);
  });

  test("stars the student typed are stars", () => {
    const saved = docToMarkup(doc(para(text("l*w*h and "), text("a*b", true))));
    expect(docToMarkup(markupToDoc(saved))).toBe(saved);
    expect(parseText(saved)).toEqual([
      {
        kind: "paragraph",
        runs: [
          { text: "l*w*h and ", bold: false, italic: false },
          { text: "a*b", bold: true, italic: false },
        ],
      },
    ]);
  });

  test("a paragraph that starts like a list item stays a paragraph", () => {
    const saved = docToMarkup(doc(para(text("1. Introduction is a paragraph")), para(text("- not a bullet"))));
    expect(parseText(saved).map((block) => block.kind)).toEqual(["paragraph", "paragraph"]);
    expect(docToMarkup(markupToDoc(saved))).toBe(saved);
    expect(
      plainText(
        parseText(saved)
          .map((block) => (block.kind === "paragraph" ? block.runs.map((run) => run.text).join("") : ""))
          .join("|"),
      ),
    ).toBe("1. Introduction is a paragraph|- not a bullet");
  });

  test("old drafts' sub-markers typed at the same level join the list (one style; Tab makes sub-items)", () => {
    const old = "1. Foo\na. sub1\nb. sub2\n2. Bar";
    expect(
      parseText(old).map((block) =>
        block.kind === "numbered" ? block.items.map((entry) => entry.marker).join(" ") : block.kind,
      ),
    ).toEqual(["1.", "a. b.", "2."]);
    expect(docToMarkup(markupToDoc(old))).toBe("1. Foo\n2. sub1\n3. sub2\n4. Bar");
  });

  test("a stray space doesn't nest a line under a list item; a tab or two spaces does", () => {
    expect(parseText("- item\n Some paragraph.").map((block) => block.kind)).toEqual(["bullets", "paragraph"]);
    expect(parseText("- item\n\tInside.").map((block) => block.kind)).toEqual(["bullets"]);
  });
});

describe("list styles", () => {
  test("reads the style from the first marker", () => {
    expect(listStyleOf("1.")).toEqual({ type: "1", start: 1, suffix: "." });
    expect(listStyleOf("iv)")).toEqual({ type: "i", start: 4, suffix: ")" });
    expect(listStyleOf("i.")).toEqual({ type: "i", start: 1, suffix: "." });
    expect(listStyleOf("c.")).toEqual({ type: "a", start: 3, suffix: "." });
  });

  test("writes markers", () => {
    expect(listMarker({ type: "i", start: 1, suffix: "." }, 8)).toBe("ix.");
    expect(listMarker({ type: "a", start: 1, suffix: ")" }, 26)).toBe("aa)");
  });
});

describe("pastes", () => {
  test("text from a PDF is told apart from text with real paragraphs", () => {
    expect(
      looksLikePdfText(
        "Traditional queue management relies on\nphysical lines and paper\ntokens that wear out and\nget lost.",
      ),
    ).toBe(true);
    expect(looksLikePdfText("First paragraph.\nSecond paragraph.\n- an item\n- another")).toBe(false);
    // Lines typed one per goal, without full stops, aren't a PDF.
    expect(
      looksLikePdfText(
        "To build a queue for small shops\nTo let customers wait from home\nTo notify customers by SMS\nTo keep daily records for owners",
      ),
    ).toBe(false);
  });

  test("a reference list copied from a PDF joins each reference's lines", () => {
    const pasted =
      '[1] M. K. Al-Sultany, "Smart Queue\nManagement," 2023.\n[2] Next.js Team. Available:\nhttps://nextjs.org/\ndocs.';
    expect(joinWrappedReferences(pasted)).toBe(
      '[1] M. K. Al-Sultany, "Smart Queue Management," 2023.\n[2] Next.js Team. Available: https://nextjs.org/docs.',
    );
    expect(joinWrappedReferences("one line only\nanother")).toBe("one line only\nanother");
    expect(joinWrappedReferences("[1] A.\n\n[2] B.\n")).toBe("[1] A.\n\n[2] B.\n");
  });
});
