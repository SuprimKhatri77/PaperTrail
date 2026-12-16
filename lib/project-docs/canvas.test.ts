import { describe, expect, test } from "bun:test";

import { canvasPrintSize, canvasScale, drawingOf, svgDataUrl } from "./canvas";
import { canvasOfDataFlow, maxDataFlowEntities } from "./data-flow-canvas";
import { findGaps } from "./checks";
import { hasContent } from "./edit";
import { proposalHtml } from "./html";
import {
  figureBlock,
  maxCanvasElements,
  maxCanvasSvgLength,
  projectDocSchema,
  type Section,
  type UseCaseDiagram,
} from "./model";
import { newProposal } from "./outlines";
import { diagramWidth, figureOfUseCases, layOutUseCases, maxDiagramHeight } from "./use-case";
import { canvasOfUseCases } from "./use-case-canvas";
import {
  canvasOfClasses,
  canvasOfTables,
  className,
  maxClassMethods,
  maxStructureBoxes,
  methodName,
} from "./structure-canvas";

const drawing = (svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>Drawn</text></svg>') => ({
  elements: [{ id: "a", type: "rectangle" as const, x: 0, y: 0 }],
  svg,
  width: 400,
  height: 300,
});

describe("canvas drawings in print", () => {
  test("print a bit smaller than the canvas, then no wider than the text or taller than a figure", () => {
    expect(canvasPrintSize(500, 250)).toEqual({ width: 400, height: 200 });
    // A starter is the layout drawn canvasScale bigger: it prints back at the text width.
    expect(canvasPrintSize(diagramWidth * canvasScale, 100).width).toBe(diagramWidth);
    expect(canvasPrintSize(2000, 500)).toEqual({
      width: diagramWidth,
      height: Math.round((500 * diagramWidth) / 2000),
    });
    expect(canvasPrintSize(300, 3000).height).toBe(maxDiagramHeight);
    expect(canvasPrintSize(0.2, 0.2)).toEqual({ width: 1, height: 1 });
  });

  test("the pages show it as an image, so nothing in a draft file's SVG can run or break out of it", () => {
    const doc = newProposal("guidelines");
    const evil = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script>"'><text>Hi</text></svg>`;
    doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: drawing(evil) }];
    const html = proposalHtml(doc, new Map());
    const figure = html.match(/<figure class="pd-figure pd-diagram-figure"[^]*?<\/figure>/)?.[0] ?? "";
    expect(figure).toMatch(/<img src="data:image\/svg\+xml;charset=utf-8,[^"<>]+" width="400" height="300" alt="">/);
    expect(figure).not.toContain("<svg");
    expect(figure).not.toContain("<script");
    expect(figure).toContain("Figure 1.1: Use Case Diagram");
    // The image is the SVG as it was.
    expect(decodeURIComponent(svgDataUrl(evil).split(",").slice(1).join(","))).toBe(evil);
  });

  test("a drawing counts as the figure's content, never as a missing image", () => {
    const section: Section = {
      ...newProposal("guidelines").sections[0],
      blocks: [{ ...figureOfUseCases(), canvas: drawing() }],
      children: [],
    };
    expect(hasContent(section)).toBe(true);
    const doc = newProposal("guidelines");
    doc.sections = [section];
    expect(findGaps(doc).some((gap) => /no image/.test(gap.message))).toBe(false);
  });

  test("a drawing left on a figure without its diagram isn't shown: the figure is a picture again", () => {
    const figure = { id: "f", type: "figure" as const, imageId: null, caption: "Flow", width: 100, canvas: drawing() };
    expect(drawingOf(figure)).toBeUndefined();
    const doc = newProposal("guidelines");
    doc.sections = [{ ...doc.sections[0], blocks: [figure], children: [] }];
    expect(proposalHtml(doc, new Map())).toContain("[Image for Figure 1.1 goes here]");
    expect(proposalHtml(doc, new Map())).not.toContain("data:image/svg");
    expect(hasContent(doc.sections[0])).toBe(false);
    expect(findGaps(doc).some((gap) => /no image/.test(gap.message))).toBe(true);
  });

  test("a draft file's drawing can't hold web embeds or generated pages, which would load or run in the canvas", () => {
    const doc = newProposal("guidelines");
    for (const type of ["iframe", "embeddable", "image", "magicframe"]) {
      const page = { id: "x", type, customData: { generationData: { status: "done", html: "<script></script>" } } };
      doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: { ...drawing(), elements: [page] } } as never];
      expect(projectDocSchema.safeParse(doc).success).toBe(false);
    }
  });

  test("a draft keeps a drawing, within its limits", () => {
    const doc = newProposal("guidelines");
    doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: drawing() }];
    expect(projectDocSchema.safeParse(doc).success).toBe(true);
    const tooMany = {
      ...drawing(),
      elements: Array.from({ length: maxCanvasElements + 1 }, (_, id) => ({ id: `${id}`, type: "line" as const })),
    };
    doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: tooMany }];
    expect(projectDocSchema.safeParse(doc).success).toBe(false);
    doc.sections[0].blocks = [{ ...figureOfUseCases(), canvas: drawing("x".repeat(maxCanvasSvgLength + 1)) }];
    expect(projectDocSchema.safeParse(doc).success).toBe(false);
  });
});

describe("a use case diagram as canvas shapes", () => {
  const diagram: UseCaseDiagram = {
    kind: "useCase",
    system: "",
    actors: [
      { id: "member", name: "Member", side: "left" },
      { id: "admin", name: "Admin", side: "right" },
    ],
    cases: [
      { id: "borrow", name: "Borrow book", actors: ["member"] },
      { id: "login", name: "Log in", actors: ["member", "admin"] },
    ],
    relations: [{ id: "r", kind: "include", from: "borrow", to: "login" }],
  };
  const shapes = canvasOfUseCases(diagram, "Library");
  const label = (shape: (typeof shapes)[number]) =>
    "label" in shape && shape.label ? shape.label.text : "text" in shape ? shape.text : undefined;

  test("the box, named like the drawn diagram, with each case an oval holding its name", () => {
    const box = shapes.find((shape) => shape.type === "rectangle");
    expect(box && label(box)).toBe("Library");
    const ovals = shapes.filter((shape) => shape.type === "ellipse" && "id" in shape && shape.id?.startsWith("case-"));
    expect(ovals.map(label).sort()).toEqual(["Borrow book", "Log in"]);
  });

  test("in the layout's places, drawn canvasScale bigger", () => {
    const layout = layOutUseCases(diagram, "Library");
    const login = layout.cases.find((item) => item.id === "login")!;
    const oval = shapes.find((shape) => "id" in shape && shape.id === "case-login")!;
    expect(oval.x).toBeCloseTo((login.cx - login.rx) * canvasScale, 0);
    expect(oval.y).toBeCloseTo((login.cy - login.ry) * canvasScale, 0);
    expect("width" in oval && oval.width).toBeCloseTo(login.rx * 2 * canvasScale, 0);
  });

  test("lines are fastened to the cases they reach, so they follow an oval moved", () => {
    const arrows = shapes.filter((shape) => shape.type === "arrow");
    const ends = arrows.map((arrow) => ("end" in arrow && arrow.end && "id" in arrow.end ? arrow.end.id : null));
    // Member → Borrow book and Log in, Admin → Log in, and the «include» arrow to Log in.
    expect(ends.sort()).toEqual(["case-borrow", "case-login", "case-login", "case-login"]);
    const include = arrows.find((arrow) => label(arrow) === "«include»")!;
    expect(include).toMatchObject({ strokeStyle: "dashed", endArrowhead: "arrow", start: { id: "case-borrow" } });
    for (const line of arrows.filter((arrow) => arrow !== include)) {
      expect(line).toMatchObject({ startArrowhead: null, endArrowhead: null });
    }
  });

  test("each actor's figure and name move as one", () => {
    const member = shapes.filter((shape) => shape.groupIds?.includes("actor-member"));
    expect(member.map((shape) => shape.type).sort()).toEqual(["ellipse", "line", "line", "line", "text"]);
    expect(member.find((shape) => shape.type === "text") && label(member.find((shape) => shape.type === "text")!)).toBe(
      "Member",
    );
  });

  test("clean lines, not Excalidraw's sketchy ones", () => {
    for (const shape of shapes.filter((item) => item.type !== "text")) {
      expect(shape).toMatchObject({ roughness: 0, strokeColor: "#000000" });
    }
  });
});

describe("a data flow diagram's starter: a context diagram", () => {
  const shapes = canvasOfDataFlow("Online Library", ["Member", "Librarian", "Payment Gateway"]);
  const byId = (id: string) => shapes.find((shape) => "id" in shape && shape.id === id)!;
  type Placed = { x: number; y: number; width: number; height: number; points: [number, number][] };
  const placed = (shape: (typeof shapes)[number]) => shape as unknown as Placed;
  const labelOf = (shape: (typeof shapes)[number]) => ("label" in shape && shape.label ? shape.label.text : undefined);
  const arrows = shapes.filter((shape) => shape.type === "arrow");
  const ends = (arrow: (typeof shapes)[number]) => [
    "start" in arrow && arrow.start && "id" in arrow.start ? arrow.start.id : null,
    "end" in arrow && arrow.end && "id" in arrow.end ? arrow.end.id : null,
  ];

  test("the system is one process, numbered 0, with a box for each name, alternately left and right", () => {
    expect(byId("process")).toMatchObject({ type: "ellipse" });
    expect(labelOf(byId("process"))).toBe("0\nOnline Library");
    const boxes = shapes.filter((shape) => shape.type === "rectangle");
    expect(boxes.map(labelOf)).toEqual(["Member", "Payment Gateway", "Librarian"]);
    const process = placed(byId("process"));
    const middle = process.x + process.width / 2;
    expect(placed(byId("entity-0-0")).x).toBeLessThan(middle);
    expect(placed(byId("entity-1-0")).x).toBeGreaterThan(middle);
  });

  test("each box has a request in and a response out, fastened at both ends", () => {
    expect(arrows).toHaveLength(6);
    for (const id of ["entity-0-0", "entity-0-1", "entity-1-0"]) {
      const request = arrows.find((arrow) => ends(arrow)[0] === id)!;
      const response = arrows.find((arrow) => ends(arrow)[1] === id)!;
      expect(ends(request)).toEqual([id, "process"]);
      expect(labelOf(request)).toBe("Request");
      expect(ends(response)).toEqual(["process", id]);
      expect(labelOf(response)).toBe("Response");
      expect(request).toMatchObject({ endArrowhead: "arrow", roughness: 0 });
    }
  });

  test("each flow starts on its box's side and ends on the circle", () => {
    const process = placed(byId("process"));
    const radius = process.width / 2;
    const centre = { x: process.x + radius, y: process.y + radius };
    for (const arrow of arrows) {
      const { x, y, points } = placed(arrow);
      const [from, to] = [points[0], points.at(-1)!].map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
      const [boxEnd, circleEnd] = ends(arrow)[0] === "process" ? [to, from] : [from, to];
      const box = placed(byId(ends(arrow).find((id) => id !== "process")!));
      expect([box.x, box.x + box.width]).toContainEqual(expect.closeTo(boxEnd.x, 0));
      expect(boxEnd.y).toBeGreaterThan(box.y);
      expect(boxEnd.y).toBeLessThan(box.y + box.height);
      expect(Math.hypot(circleEnd.x - centre.x, circleEnd.y - centre.y)).toBeCloseTo(radius, 0);
    }
  });

  test("User and Admin when no one is named yet, at most six boxes, and System for an untitled project", () => {
    const empty = canvasOfDataFlow(" ", ["", " "]);
    expect(empty.filter((shape) => shape.type === "rectangle").map(labelOf)).toEqual(["User", "Admin"]);
    expect(labelOf(empty.find((shape) => shape.type === "ellipse")!)).toBe("0\nSystem");
    const many = canvasOfDataFlow(
      "X",
      Array.from({ length: 9 }, (_, index) => `Entity ${index}`),
    );
    expect(many.filter((shape) => shape.type === "rectangle")).toHaveLength(maxDataFlowEntities);
  });
});

describe("a data flow diagram in the pages", () => {
  const figure = (canvas?: ReturnType<typeof drawing>) => ({
    ...figureBlock("Data Flow Diagram"),
    diagram: { kind: "dataFlow" as const },
    ...(canvas ? { canvas } : {}),
  });
  const docWith = (block: ReturnType<typeof figure>) => {
    const doc = newProposal("guidelines");
    doc.sections = [{ ...doc.sections[0], blocks: [block], children: [] }];
    return doc;
  };

  test("shows once drawn on the canvas, and counts as the figure's content", () => {
    const doc = docWith(figure(drawing()));
    expect(projectDocSchema.safeParse(doc).success).toBe(true);
    expect(proposalHtml(doc, new Map())).toMatch(
      /<figure class="pd-figure pd-diagram-figure"[^>]*><img src="data:image\/svg/,
    );
    expect(hasContent(doc.sections[0])).toBe(true);
    expect(findGaps(doc).some((gap) => /no image/.test(gap.message))).toBe(false);
  });

  test("not drawn yet, it's a figure still to fill", () => {
    const doc = docWith(figure());
    expect(proposalHtml(doc, new Map())).toContain("[Image for Figure 1.1 goes here]");
    expect(hasContent(doc.sections[0])).toBe(false);
    expect(findGaps(doc).some((gap) => /no image/.test(gap.message))).toBe(true);
  });
});

describe("class and ER diagram starters", () => {
  type Placed = { id: string; x: number; y: number; width: number; height: number; groupIds: string[] };
  type Shapes = ReturnType<typeof canvasOfClasses>;
  const placed = (shape: Shapes[number]) => shape as unknown as Placed;
  const labelOf = (shape: Shapes[number]) => ("label" in shape && shape.label ? shape.label.text : undefined);
  const titles = (shapes: Shapes) => shapes.filter((shape) => !placed(shape).id.includes("-part-")).map(labelOf);
  const actors = [
    { name: "Library member", cases: ["Borrow a book", "Log in", "log-in", "PDF report"] },
    { name: "Librarian", cases: [] },
  ];

  test("names become UML names", () => {
    expect(className("Library member")).toBe("LibraryMember");
    expect(className(" -- ")).toBe("Class");
    expect(methodName("Borrow a book")).toBe("borrowABook");
    expect(methodName("PDF report")).toBe("pdfReport");
    expect(methodName("View / search catalogue")).toBe("viewSearchCatalogue");
  });

  test("a class for each actor: its name, an id and a name, then its use cases as methods", () => {
    const shapes = canvasOfClasses(actors);
    expect(titles(shapes)).toEqual(["LibraryMember", "Librarian"]);
    const parts = (index: number) => shapes.filter((shape) => placed(shape).id.startsWith(`class-${index}-part-`));
    expect(parts(0).map(labelOf)).toEqual(["- id: int\n- name: String", "+ borrowABook()\n+ logIn()\n+ pdfReport()"]);
    expect(parts(1).map(labelOf)).toEqual(["- id: int\n- name: String", "+ operation()"]);
    expect(parts(0)[0]).toMatchObject({ label: { textAlign: "left", verticalAlign: "top" } });
    const many = canvasOfClasses([{ name: "A", cases: Array.from({ length: 15 }, (_, index) => `Case ${index}`) }]);
    expect(labelOf(many.at(-1)!)!.split("\n")).toHaveLength(maxClassMethods);
  });

  test("a class's parts are stacked one under the other, as wide as each other, and grouped", () => {
    const [title, attributes, methods] = canvasOfClasses(actors).slice(0, 3).map(placed);
    expect(attributes.y).toBe(title.y + title.height);
    expect(methods.y).toBe(attributes.y + attributes.height);
    expect(methods.height).toBeGreaterThan(attributes.height);
    expect(new Set([title, attributes, methods].map((part) => part.width)).size).toBe(1);
    expect(new Set([title, attributes, methods].map((part) => part.groupIds.join()))).toEqual(
      new Set(["class-0-group"]),
    );
    expect(title.width).toBeGreaterThan("+ borrowABook()".length * 7);
  });

  test("an ER table for each actor, with its key, in rows of three that don't overlap", () => {
    const shapes = canvasOfTables(Array.from({ length: 8 }, (_, index) => ({ name: `Table ${index}`, cases: [] })));
    expect(titles(shapes)).toHaveLength(maxStructureBoxes);
    expect(labelOf(shapes[1])).toBe("id (PK)\nname");
    const boxes = shapes.map(placed).filter((shape) => !shape.id.includes("-part-"));
    const bodies = shapes.map(placed).filter((shape) => shape.id.includes("-part-"));
    const whole = boxes.map((box, index) => ({ ...box, height: box.height + bodies[index].height }));
    for (const [index, a] of whole.entries()) {
      for (const b of whole.slice(index + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    }
    expect(new Set(boxes.map((box) => box.y)).size).toBe(2);
  });

  test("User and Admin when no one is named yet", () => {
    expect(titles(canvasOfClasses([{ name: " ", cases: [] }]))).toEqual(["User", "Admin"]);
    expect(titles(canvasOfTables([]))).toEqual(["User", "Admin"]);
  });

  test("a class or ER diagram shows in the pages once drawn, and is a figure to fill until then", () => {
    for (const kind of ["class", "entityRelationship"] as const) {
      const doc = newProposal("guidelines");
      const block = { ...figureBlock("Diagram"), diagram: { kind } };
      doc.sections = [{ ...doc.sections[0], blocks: [{ ...block, canvas: drawing() }], children: [] }];
      expect(projectDocSchema.safeParse(doc).success).toBe(true);
      expect(proposalHtml(doc, new Map())).toMatch(/<img src="data:image\/svg/);
      expect(hasContent(doc.sections[0])).toBe(true);
      doc.sections[0].blocks = [block];
      expect(hasContent(doc.sections[0])).toBe(false);
      expect(findGaps(doc).some((gap) => /no image/.test(gap.message))).toBe(true);
    }
  });
});
