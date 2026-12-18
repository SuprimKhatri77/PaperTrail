import { describe, expect, test } from "bun:test";

import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { agentParts, applyFills, drawFills, matchReply, revertFills } from "./agent";
import {
  agentDiagramOf,
  isStarterUseCase,
  parseClasses,
  parseDataFlow,
  parseEr,
  parseUseCases,
} from "./agent-diagrams";
import { demoProject } from "./agent-demo-text";
import { placeOnGrid } from "./canvas";
import { canvasOfClassModel } from "./class-canvas";
import { canvasOfErModel } from "./er-canvas";
import { figureBlock, type FigureBlock, type ProjectDoc, type Section } from "./model";
import { defaultDetails, newDoc } from "./outlines";
import { defaultUseCase, figureOfUseCases } from "./use-case";

const proposal = () => newDoc("proposal", "guidelines", defaultDetails("proposal", "pu"));

function figures(sections: Section[]): FigureBlock[] {
  return sections.flatMap((section) => [
    ...section.blocks.filter((block): block is FigureBlock => block.type === "figure"),
    ...figures(section.children),
  ]);
}
const figureCaptioned = (doc: ProjectDoc, caption: string) =>
  figures(doc.sections).find((block) => block.caption === caption)!;

/** A stand-in for the browser's drawing. */
const stand = async () => ({ elements: [], svg: "<svg/>", width: 100, height: 80 });

describe("parseEr", () => {
  test("reads entities with their key first, and relationships, adding an entity only a relationship names", () => {
    const model = parseEr(
      [
        "- **Entity:** Patient (name, patient_id PK, phone)",
        "Entity: Token (token_id PK, number, patient_id FK)",
        "Relationship: Patient 1-N Token (books)",
        "Relationship: token n:m doctor",
        "Some words the agent added.",
      ].join("\n"),
    )!;
    expect(model.entities).toEqual([
      {
        name: "Patient",
        attributes: [
          { name: "patient_id", key: true },
          { name: "name", key: false },
          { name: "phone", key: false },
        ],
      },
      {
        name: "Token",
        attributes: [
          { name: "token_id", key: true },
          { name: "number", key: false },
          { name: "patient_id", key: false },
        ],
      },
      { name: "doctor", attributes: [] },
    ]);
    expect(model.relationships).toEqual([
      { from: "Patient", to: "Token", fromCard: "1", toCard: "N", name: "books" },
      { from: "Token", to: "doctor", fromCard: "M", toCard: "N", name: "Has" },
    ]);
  });

  test("nothing to draw is null", () => {
    expect(parseEr("The ER diagram shows the entities.")).toBeNull();
  });
});

describe("parseDataFlow", () => {
  test("reads the flows either way round, the system by its word or its name", () => {
    const model = parseDataFlow(
      [
        "Process: QueueEase",
        "Entity: Patient",
        "Flow: Patient -> System: Token request",
        "Flow: QueueEase → Patient: Token number",
        "Flow: System > SMS Gateway: Turn alert",
        "Flow: Patient > System: Token request",
      ].join("\n"),
    )!;
    expect(model).toEqual({
      process: "QueueEase",
      entities: [
        { name: "Patient", inputs: ["Token request"], outputs: ["Token number"] },
        { name: "SMS Gateway", inputs: [], outputs: ["Turn alert"] },
      ],
    });
  });
});

describe("parseClasses", () => {
  test("reads classes in parts, with UML marks, and their relationships", () => {
    const model = parseClasses(
      [
        "Class: Library Member | memberId: int, - name: String | borrow(book: Book, days: int), returnBook",
        "Class: Book",
        "Association: Library Member 1 -- 0..* Book (borrows)",
        "Inheritance: Librarian > Staff",
        "Composition: Book 1 -- * Page",
      ].join("\n"),
    )!;
    expect(model.classes[0]).toEqual({
      name: "LibraryMember",
      attributes: ["- memberId: int", "- name: String"],
      methods: ["+ borrow(book: Book, days: int)", "+ returnBook()"],
    });
    expect(model.classes.map((each) => each.name)).toEqual(["LibraryMember", "Book", "Librarian", "Staff", "Page"]);
    expect(model.relations).toEqual([
      { kind: "association", from: "LibraryMember", to: "Book", fromMany: "1", toMany: "0..*", name: "borrows" },
      { kind: "inheritance", from: "Librarian", to: "Staff", fromMany: "", toMany: "", name: "" },
      { kind: "composition", from: "Book", to: "Page", fromMany: "1", toMany: "*", name: "" },
    ]);
  });
});

describe("parseUseCases", () => {
  test("reads actors, use cases and their relations; actors stand left and right in turn", () => {
    const diagram = parseUseCases(
      [
        "Actor: Patient",
        "Use case: Book a token (Patient)",
        "Use case: Log in (Patient, Doctor)",
        "Use case: Get an SMS alert",
        "Include: Book a token > Log in",
        "Extend: Get an SMS alert > Book a token",
        "Include: Nothing > Log in",
      ].join("\n"),
    )!;
    expect(diagram.actors.map((actor) => [actor.name, actor.side])).toEqual([
      ["Patient", "left"],
      ["Doctor", "right"],
    ]);
    const name = (id: string) => diagram.cases.find((each) => each.id === id)?.name;
    expect(diagram.cases.find((each) => each.name === "Log in")!.actors).toEqual(diagram.actors.map((a) => a.id));
    expect(diagram.relations.map((each) => [each.kind, name(each.from), name(each.to)])).toEqual([
      ["include", "Book a token", "Log in"],
      ["extend", "Get an SMS alert", "Book a token"],
    ]);
    expect(diagram.system).toBe("");
  });

  test("a new figure's lists are the starter's; the agent's aren't", () => {
    expect(isStarterUseCase(defaultUseCase())).toBe(true);
    expect(isStarterUseCase(parseUseCases(demoProject.diagrams.useCase)!)).toBe(false);
  });
});

type Box = { x: number; y: number; width: number; height: number };
const boxes = (shapes: ExcalidrawElementSkeleton[], types: string[]) =>
  shapes.filter((shape) => types.includes(shape.type)) as unknown as (Box & { id?: string })[];
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function fastenedToShapes(shapes: ExcalidrawElementSkeleton[]) {
  const ids = new Set(shapes.flatMap((shape) => (shape.id ? [shape.id] : [])));
  expect(ids.size).toBe(shapes.filter((shape) => shape.id).length);
  for (const shape of shapes) {
    if (shape.type !== "arrow") continue;
    for (const end of [shape.start, shape.end]) expect(ids.has((end as { id: string }).id)).toBe(true);
  }
}

describe("the agent's diagrams laid out", () => {
  test("an ER diagram: its boxes, diamonds and ovals don't overlap, and every line is fastened", () => {
    const shapes = canvasOfErModel(parseEr(demoProject.diagrams.entityRelationship)!);
    fastenedToShapes(shapes);
    const all = boxes(shapes, ["rectangle", "diamond", "ellipse"]);
    expect(all.filter((shape) => shape.id?.startsWith("entity-") && !shape.id.includes("attribute"))).toHaveLength(5);
    for (const [index, a] of all.entries()) for (const b of all.slice(index + 1)) expect(overlap(a, b)).toBe(false);
  });

  test("a class diagram: its classes don't overlap, and every line is fastened", () => {
    const shapes = canvasOfClassModel(parseClasses(demoProject.diagrams.class)!);
    fastenedToShapes(shapes);
    const titles = boxes(shapes, ["rectangle"]).filter((shape) => /^class-\d+$/.test(shape.id ?? ""));
    expect(titles).toHaveLength(6);
    for (const [index, a] of titles.entries())
      for (const b of titles.slice(index + 1)) expect(overlap(a, b)).toBe(false);
  });

  test("boxes joined in a chain go next to each other, no line through another box", () => {
    const chain = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ] as const;
    const cells = placeOnGrid(5, chain, 2);
    expect(new Set(cells.map((cell) => `${cell.column},${cell.row}`)).size).toBe(5);
    for (const [a, b] of chain) {
      expect(Math.abs(cells[a].column - cells[b].column) + Math.abs(cells[a].row - cells[b].row)).toBe(1);
    }
  });
});

describe("diagram parts of the reply", () => {
  test("a figure is a part by its diagram or its caption; a picture's caption or a Gantt chart isn't", () => {
    expect(agentDiagramOf(figureBlock("Entity Relationship Diagram"))).toBe("entityRelationship");
    expect(agentDiagramOf(figureBlock("Context Level DFD"))).toBe("dataFlow");
    expect(agentDiagramOf(figureOfUseCases())).toBe("useCase");
    expect(agentDiagramOf({ ...figureBlock("Diagram"), diagram: { kind: "sequence" } })).toBeNull();
    expect(agentDiagramOf(figureBlock("Login Screen"))).toBeNull();
    const parts = agentParts(proposal()).filter((part) => part.kind === "diagram");
    expect(parts.map((part) => [part.marker, part.diagram])).toEqual([
      ["Figure 7.1 Entity Relationship Diagram", "entityRelationship"],
      ["Figure 7.2 Use Case Diagram", "useCase"],
      ["Figure 7.3 Data Flow Diagram", "dataFlow"],
      ["Figure 7.4 Class Diagram", "class"],
    ]);
  });

  test("fills the use case lists and the drawings, and Undo takes them back", async () => {
    const doc = proposal();
    const reply = [
      "@@ Fig. 7.2: Use Case Diagram",
      demoProject.diagrams.useCase,
      "@@ Figure 9.9 Data Flow Diagram",
      demoProject.diagrams.dataFlow,
      "@@ Figure 7.1 Entity Relationship Diagram",
      "The diagram shows the entities.",
    ].join("\n");
    const matched = matchReply(doc, reply);
    expect(matched.fills.map((fill) => [fill.part.marker, fill.state, fill.about])).toEqual([
      ["Figure 7.2 Use Case Diagram", "new", "4 actors, 10 use cases"],
      ["Figure 7.3 Data Flow Diagram", "new", "5 external entities"],
    ]);
    // Words where its lines should be draw nothing.
    expect(matched.unplaced).toEqual(["Figure 7.1 Entity Relationship Diagram"]);

    // Not drawn yet, the data flow diagram doesn't go in.
    const undrawn = applyFills(doc, matched.fills);
    expect(figureCaptioned(undrawn, "Data Flow Diagram").canvas).toBeUndefined();

    const { fills } = await drawFills(matched.fills, stand);
    const filled = applyFills(doc, fills);
    const useCase = figureCaptioned(filled, "Use Case Diagram");
    expect(useCase.diagram?.kind === "useCase" && useCase.diagram.actors.map((actor) => actor.name)).toEqual([
      "Patient",
      "Receptionist",
      "Doctor",
      "Administrator",
    ]);
    const dataFlow = figureCaptioned(filled, "Data Flow Diagram");
    expect(dataFlow.diagram).toEqual({ kind: "dataFlow" });
    expect(dataFlow.canvas?.svg).toBe("<svg/>");

    // Now the student's own: written over only when ticked.
    expect(matchReply(filled, reply).fills.map((fill) => fill.state)).toEqual(["replaces", "replaces"]);
    expect(revertFills(filled, fills).doc.sections).toEqual(doc.sections);
  });

  test("a figure with a picture is the student's; a diagram that can't be drawn is left out", async () => {
    const doc = proposal();
    figureCaptioned(doc, "Class Diagram").imageId = "a-picture";
    const [fill] = matchReply(doc, ["@@ Figure 7.4 Class Diagram", demoProject.diagrams.class].join("\n")).fills;
    expect(fill.state).toBe("replaces");
    const { fills, failed } = await drawFills([fill], async () => {
      throw new Error("no canvas here");
    });
    expect(fills).toEqual([]);
    expect(failed).toEqual([fill]);
  });
});
