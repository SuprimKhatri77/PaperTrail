import { describe, expect, test } from "bun:test";

import { findGaps } from "./checks";
import { hasContent } from "./edit";
import { proposalHtml } from "./html";
import { maxUseCaseActors, projectDocSchema, type Section, type UseCaseDiagram } from "./model";
import { newProposal } from "./outlines";
import {
  defaultUseCase,
  drawUseCases,
  figureOfUseCases,
  layOutUseCases,
  namesInDiagrams,
  orderCases,
  useCaseEdits,
  wrapText,
} from "./use-case";

/** A diagram from short names: actors "Name:left", cases "Name:Actor,Actor". */
function diagram(actors: string[], cases: string[], relations: [string, "include" | "extend", string][] = []) {
  const result: UseCaseDiagram = {
    kind: "useCase",
    system: "Library",
    actors: actors.map((spec) => {
      const [name, side] = spec.split(":");
      return { id: name, name, side: side === "right" ? "right" : "left" };
    }),
    cases: cases.map((spec) => {
      const [name, users = ""] = spec.split(":");
      return { id: name, name, actors: users.split(",").filter(Boolean) };
    }),
    relations: relations.map(([from, kind, to], index) => ({ id: `r${index}`, kind, from, to })),
  };
  return result;
}

const drawnOrder = (layout: ReturnType<typeof layOutUseCases>) =>
  [...layout.cases].sort((a, b) => a.cy - b.cy).map((item) => item.id);

describe("use case layout", () => {
  test("the cases keep the order they're listed in when no line would cross another case", () => {
    const start = defaultUseCase();
    expect(drawnOrder(layOutUseCases(start, ""))).toEqual(start.cases.map((item) => item.id));
    const plain = diagram(["User:left", "Admin:right"], ["Register:User", "Log in:User,Admin", "Manage users:Admin"]);
    expect(drawnOrder(layOutUseCases(plain, ""))).toEqual(["Register", "Log in", "Manage users"]);
  });

  test("an actor's cases are kept together, so its lines don't run behind other actors' cases", () => {
    const tangled = diagram(
      ["User:left", "Admin:right", "Bank:right"],
      ["Register:User", "Log in:User,Admin", "Manage users:Admin", "View reports:Admin", "Pay fee:User,Bank"],
    );
    const order = orderCases(tangled.cases, new Map(tangled.cases.map((item) => [item.id, item.actors])), []).map(
      (item) => item.id,
    );
    for (const actor of ["User", "Admin", "Bank"]) {
      const spots = order.flatMap((id, index) =>
        tangled.cases.find((item) => item.id === id)!.actors.includes(actor) ? [index] : [],
      );
      expect(Math.max(...spots) - Math.min(...spots) + 1).toBe(spots.length);
    }
  });

  test("actors stand on their side of the box, level with the cases they use", () => {
    const layout = layOutUseCases(
      diagram(["User:left", "Admin:right"], ["A:User", "B:User", "C:Admin", "D:Admin", "E:Admin"]),
      "",
    );
    const user = layout.actors.find((item) => item.id === "User")!;
    const admin = layout.actors.find((item) => item.id === "Admin")!;
    expect(user.x).toBeLessThan(layout.box.x);
    expect(admin.x).toBeGreaterThan(layout.box.x + layout.box.width);
    const level = (ids: string[]) =>
      ids.map((id) => layout.cases.find((item) => item.id === id)!.cy).reduce((a, b) => a + b) / ids.length;
    expect(Math.abs(user.hand.y - level(["A", "B"]))).toBeLessThan(1);
    expect(Math.abs(admin.hand.y - level(["C", "D", "E"]))).toBeLessThan(1);
    expect(layout.links).toHaveLength(5);
  });

  test("a case only reached through «include» sits in a second column, level with the case that includes it", () => {
    const layout = layOutUseCases(
      diagram(["User:left"], ["Borrow:User", "Return:User", "Log in"], [["Borrow", "include", "Log in"]]),
      "",
    );
    const borrow = layout.cases.find((item) => item.id === "Borrow")!;
    const login = layout.cases.find((item) => item.id === "Log in")!;
    expect(login.cx).toBeGreaterThan(borrow.cx);
    expect(login.cy).toBeCloseTo(borrow.cy, 0);
    expect(layout.relations).toHaveLength(1);
    expect(layout.relations[0].line).toStartWith("M");
  });

  test("an arrow between neighbours in a column is straight; between cases further apart it curves round", () => {
    const near = layOutUseCases(
      diagram(["User:left"], ["Return:User", "Pay fine:User"], [["Pay fine", "extend", "Return"]]),
      "",
    );
    expect(near.relations[0].line).not.toContain("C");
    const far = layOutUseCases(
      diagram(
        ["User:left", "Admin:right"],
        ["A:User", "B:User", "C:User,Admin", "D:Admin"],
        [
          ["A", "include", "D"],
          ["A", "include", "C"],
        ],
      ),
      "",
    );
    expect(far.relations.some((relation) => relation.line.includes("C"))).toBe(true);
  });

  test("lines to actors or cases that are gone, and arrows to the same case, are left out", () => {
    const broken = diagram(["User:left"], ["A:User,Ghost", "B"], [["A", "include", "A"]]);
    broken.relations.push({ id: "x", kind: "extend", from: "A", to: "Nowhere" });
    const layout = layOutUseCases(broken, "");
    expect(layout.links).toHaveLength(1);
    expect(layout.relations).toHaveLength(0);
  });
});

describe("use case drawing", () => {
  test("the box is named after the system, else the project, else just System", () => {
    const named = diagram(["User:left"], ["A:User"]);
    expect(drawUseCases(named, "Project").svg).toContain(">Library<");
    expect(drawUseCases({ ...named, system: " " }, "Project").svg).toContain(">Project<");
    expect(drawUseCases({ ...named, system: "" }, "").svg).toContain(">System<");
  });

  test("names are escaped", () => {
    const svg = drawUseCases(diagram(["<b>:left"], ["Fish & <chips>:<b>"]), "").svg;
    expect(svg).toContain("Fish &amp; &lt;chips&gt;");
    expect(svg).not.toContain("<chips>");
    expect(svg).not.toContain("<b>");
  });

  test("a tall diagram is drawn smaller, no taller than a figure's image", () => {
    const many = diagram(
      ["User:left"],
      Array.from({ length: 30 }, (_, index) => `Case ${index}:User`),
    );
    const drawn = drawUseCases(many, "");
    expect(drawn.height).toBeLessThanOrEqual(720);
    expect(drawn.width).toBeLessThan(554);
  });

  test("text breaks into lines at spaces, and a word too long for one line is split", () => {
    expect(wrapText("Issue book to member", 80, 13)).toEqual(["Issue book to", "member"]);
    const parts = wrapText("Supercalifragilisticexpialidocious", 60, 13);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join("")).toBe("Supercalifragilisticexpialidocious");
  });

  test("the pages draw it in its figure, with the caption", () => {
    const doc = newProposal("guidelines");
    doc.details.title = "Library Management System";
    doc.sections[0].blocks = [figureOfUseCases()];
    const html = proposalHtml(doc, new Map());
    expect(html).toMatch(/<figure class="pd-figure pd-diagram-figure" id="b-[^"]+"><svg [^>]*role="img"/);
    expect(html).toContain(">Library Management System<");
    expect(html).toContain("Figure 1.1: Use Case Diagram");
  });
});

describe("use case edits", () => {
  const sample = () => diagram(["User:left", "Admin:right"], ["A:User", "B:User,Admin", "C"], [["A", "include", "C"]]);

  test("removing an actor takes its lines away; removing a case takes its arrows", () => {
    const withoutUser = useCaseEdits.removeActor(sample(), "User");
    expect(withoutUser.cases.map((item) => item.actors)).toEqual([[], ["Admin"], []]);
    const withoutC = useCaseEdits.removeCase(sample(), "C");
    expect(withoutC.relations).toEqual([]);
  });

  test("a new actor goes on the side with fewer, up to the most a diagram takes", () => {
    let one = diagram(["User:left"], []);
    one = useCaseEdits.addActor(one);
    expect(one.actors[1].side).toBe("right");
    let full = diagram([], []);
    for (let index = 0; index < maxUseCaseActors + 2; index++) full = useCaseEdits.addActor(full);
    expect(full.actors).toHaveLength(maxUseCaseActors);
  });

  test("ticking an actor draws its line once; unticking takes it away", () => {
    const ticked = useCaseEdits.setUses(useCaseEdits.setUses(sample(), "C", "Admin", true), "C", "Admin", true);
    expect(ticked.cases[2].actors).toEqual(["Admin"]);
    expect(useCaseEdits.setUses(ticked, "C", "Admin", false).cases[2].actors).toEqual([]);
  });

  test("cases move one place at a time and stop at the ends; an arrow needs two cases", () => {
    expect(useCaseEdits.moveCase(sample(), "A", -1)).toEqual(sample());
    expect(useCaseEdits.moveCase(sample(), "A", 1).cases.map((item) => item.id)).toEqual(["B", "A", "C"]);
    const lone = diagram([], ["A"]);
    expect(useCaseEdits.addRelation(lone)).toEqual(lone);
    expect(useCaseEdits.addRelation(sample()).relations.at(-1)).toMatchObject({ from: "B", to: "C" });
  });
});

describe("use case diagrams in the document", () => {
  test("a new proposal starts its use case figure as a diagram; it counts as written and needs no image", () => {
    const doc = newProposal("guidelines");
    const figures: Section[] = [];
    const walk = (sections: Section[]) => {
      for (const section of sections) {
        if (section.blocks.some((block) => block.type === "figure" && block.diagram)) figures.push(section);
        walk(section.children);
      }
    };
    walk(doc.sections);
    expect(figures.length).toBeGreaterThan(0);
    expect(hasContent(figures[0])).toBe(true);
    const ids = findGaps(doc).map((gap) => gap.id);
    for (const section of figures) {
      for (const block of section.blocks) if (block.type === "figure") expect(ids).not.toContain(`image-${block.id}`);
    }
  });

  test("names already used by the document's diagrams are offered once each, A to Z", () => {
    const first = figureOfUseCases();
    const second = figureOfUseCases();
    second.diagram = diagram(["librarian:left", "Member:left", "Librarian:right"], []);
    const sections: Section[] = [
      {
        id: "s1",
        title: "One",
        blocks: [first],
        children: [{ id: "s2", title: "Two", blocks: [second], children: [] }],
      },
    ];
    expect(namesInDiagrams(sections)).toEqual(["Admin", "librarian", "Member", "User"]);
  });

  test("a saved draft with a diagram reads back; one with too many actors doesn't", () => {
    const doc = newProposal("guidelines");
    expect(projectDocSchema.safeParse(JSON.parse(JSON.stringify(doc))).success).toBe(true);
    const figure = figureOfUseCases();
    figure.diagram = diagram(
      Array.from({ length: maxUseCaseActors + 1 }, (_, index) => `A${index}:left`),
      [],
    );
    doc.sections[0].blocks = [figure];
    expect(projectDocSchema.safeParse(JSON.parse(JSON.stringify(doc))).success).toBe(false);
  });
});
