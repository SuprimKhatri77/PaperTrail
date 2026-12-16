import { describe, expect, test } from "bun:test";

import { newSection } from "./edit";
import { proposalHtml } from "./html";
import {
  documentListStyle,
  firstListStyle,
  levelMarker,
  levelStyle,
  objectivesListStyle,
  objectivesSectionIds,
} from "./list-style";
import { textBlock } from "./model";
import { newProposal } from "./outlines";

/** A proposal with an Objectives section and one other, holding these texts. */
function doc(objectives: string, other: string) {
  const proposal = newProposal("classic");
  proposal.sections = [
    { ...newSection("Introduction"), blocks: [textBlock(other)] },
    {
      ...newSection("Objectives"),
      blocks: [textBlock(objectives)],
      children: [{ ...newSection("Specific goals"), blocks: [textBlock("")] }],
    },
  ];
  return proposal;
}

describe("levels", () => {
  test("each style nests the way reports do, then cycles bullets like Word", () => {
    expect([0, 1, 2, 3, 4].map((depth) => levelStyle("disc", depth))).toEqual([
      "disc",
      "circle",
      "square",
      "disc",
      "circle",
    ]);
    expect([0, 1, 2, 3].map((depth) => levelStyle("decimal", depth))).toEqual(["decimal", "roman", "disc", "circle"]);
    expect([0, 1, 2].map((depth) => levelStyle("roman", depth))).toEqual(["roman", "alpha", "disc"]);
    expect([0, 1, 2].map((depth) => levelStyle("alpha", depth))).toEqual(["alpha", "roman", "disc"]);
  });

  test("markers", () => {
    expect(levelMarker("disc", 4)).toBe("•");
    expect(levelMarker("square", 0)).toBe("▪");
    expect(levelMarker("decimal", 2)).toBe("3.");
    expect(levelMarker("decimal", 0, 4)).toBe("4.");
    expect(levelMarker("roman", 3)).toBe("iv.");
    expect(levelMarker("alpha", 27)).toBe("bb.");
  });
});

describe("which style a document uses", () => {
  test("the first list with writing in it decides, until one is picked", () => {
    expect(firstListStyle("Intro.\n- \n1) first")).toBe("decimal");
    expect(firstListStyle("i. one")).toBe("roman");
    expect(firstListStyle("b. two")).toBe("alpha");
    expect(firstListStyle("- one")).toBe("disc");
    expect(firstListStyle("No list.")).toBeNull();

    const proposal = doc("i. Build a queue", "Text.\n1. First");
    expect(documentListStyle(proposal)).toBe("decimal");
    // The Objectives match the rest until they're given their own.
    expect(objectivesListStyle(proposal)).toBe("decimal");
    proposal.details.objectivesListStyle = "roman";
    expect(objectivesListStyle(proposal)).toBe("roman");
    proposal.details.listStyle = "disc";
    expect(documentListStyle(proposal)).toBe("disc");
  });

  test("the Objectives' list counts only when no other part has one; none at all is bullets", () => {
    expect(documentListStyle(doc("a. Build a queue", "Just text."))).toBe("alpha");
    expect(documentListStyle(doc("", "Just text."))).toBe("disc");
  });

  test("Objectives cover the sections under them too", () => {
    const proposal = doc("", "");
    expect([...objectivesSectionIds(proposal.sections)]).toEqual([
      proposal.sections[1].id,
      proposal.sections[1].children[0].id,
    ]);
  });
});

describe("drawn in the document's style, whatever was typed", () => {
  test("preview: bullets typed in a numbered document are numbered; Objectives keep theirs; a typed start stays", () => {
    const proposal = doc(
      "- Build a queue\n- Notify customers",
      "1. Functional:\n  - Login\n- Payments\n\nText.\n3. Third\n4. Fourth",
    );
    proposal.details.objectivesListStyle = "roman";
    const html = proposalHtml(proposal, new Map());
    expect(html).toContain(
      '<ol><li data-marker="1."><p class="pd-li">Functional:</p><ol><li data-marker="i."><p class="pd-li">Login</p></li></ol></li><li data-marker="2."><p class="pd-li">Payments</p></li></ol>',
    );
    expect(html).toContain(
      '<ol><li data-marker="3."><p class="pd-li">Third</p></li><li data-marker="4."><p class="pd-li">Fourth</p></li></ol>',
    );
    expect(html).toContain(
      '<ol><li data-marker="i."><p class="pd-li">Build a queue</p></li><li data-marker="ii."><p class="pd-li">Notify customers</p></li></ol>',
    );
  });

  test("preview: a bulleted document draws numbered lists as bullets, nested o", () => {
    const proposal = doc("", "1. One\n  i. Sub");
    proposal.details.listStyle = "disc";
    expect(proposalHtml(proposal, new Map())).toContain(
      '<ul><li data-marker="•"><p class="pd-li">One</p><ul><li data-marker="o"><p class="pd-li">Sub</p></li></ul></li></ul>',
    );
  });
});
