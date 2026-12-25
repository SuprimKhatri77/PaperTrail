import { describe, expect, test } from "bun:test";

import { type CanvasShape, canvasPrintSize, canvasScale, drawingOf, followed, svgDataUrl } from "./canvas";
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
import { canvasOfEntities, erAttributes, erRelationship, maxErEntities } from "./er-canvas";
import { canvasOfClasses, className, maxClassMethods, maxClasses, methodName, restacked } from "./class-canvas";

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

  test("classes go in rows of three that don't overlap, six at most", () => {
    const shapes = canvasOfClasses(Array.from({ length: 8 }, (_, index) => ({ name: `Class ${index}`, cases: [] })));
    expect(titles(shapes)).toHaveLength(maxClasses);
    const boxes = shapes.map(placed).filter((shape) => !shape.id.includes("-part-"));
    const whole = boxes.map((box) => {
      const parts = shapes.map(placed).filter((shape) => shape.id.startsWith(`${box.id}-part-`));
      return { ...box, height: box.height + parts.reduce((sum, part) => sum + part.height, 0) };
    });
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
  });

  test("a diagram drawn on the canvas shows in the pages once drawn, and is a figure to fill until then", () => {
    for (const kind of [
      "class",
      "entityRelationship",
      "sequence",
      "activity",
      "state",
      "component",
      "deployment",
      "architecture",
    ] as const) {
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

describe("an ER diagram's starter, in Chen notation", () => {
  type Shapes = ReturnType<typeof canvasOfEntities>;
  type Placed = { id?: string; x: number; y: number; width: number; height: number; points: [number, number][] };
  const placed = (shape: Shapes[number]) => shape as unknown as Placed;
  const labelOf = (shape: Shapes[number]) => ("label" in shape && shape.label ? shape.label.text : undefined);
  const ofType = (shapes: Shapes, type: string) => shapes.filter((shape) => shape.type === type);
  const ends = (arrow: Shapes[number]) => [
    "start" in arrow && arrow.start && "id" in arrow.start ? arrow.start.id : null,
    "end" in arrow && arrow.end && "id" in arrow.end ? arrow.end.id : null,
  ];
  const actors = (...names: string[]) => names.map((name) => ({ name, cases: [] }));

  test("an entity for each actor, with its attributes in ovals joined to it, the key underlined", () => {
    const shapes = canvasOfEntities(actors("Member", "Librarian", "Book Supplier"));
    expect(ofType(shapes, "rectangle").map(labelOf)).toEqual(["Member", "Librarian", "Book Supplier"]);
    expect(ofType(shapes, "ellipse").map(labelOf)).toEqual([...erAttributes, ...erAttributes, ...erAttributes]);
    const lines = ofType(shapes, "arrow");
    for (const oval of ofType(shapes, "ellipse")) {
      const id = placed(oval).id!;
      const entity = id.slice(0, id.indexOf("-attribute"));
      expect(lines.some((line) => ends(line).join() === `${entity},${id}`)).toBe(true);
    }
    // One underline per entity, under its key, grouped with the key's oval.
    const underlines = ofType(shapes, "line");
    expect(underlines).toHaveLength(3);
    const key = shapes.find((shape) => placed(shape).id === "entity-0-attribute-0")!;
    expect("groupIds" in underlines[0] && underlines[0].groupIds).toEqual("groupIds" in key && key.groupIds);
    const box = placed(key);
    const { x, y, points } = placed(underlines[0]);
    expect(y).toBeGreaterThan(box.y + box.height / 2);
    expect(y).toBeLessThan(box.y + box.height);
    expect(x).toBeGreaterThan(box.x);
    expect(x + points[1][0]).toBeLessThan(box.x + box.width);
  });

  test("each entity is joined to the next by a relationship diamond, 1 to N", () => {
    const shapes = canvasOfEntities(actors("Member", "Librarian", "Book Supplier"));
    const diamonds = ofType(shapes, "diamond");
    expect(diamonds.map(labelOf)).toEqual([erRelationship, erRelationship]);
    const lines = ofType(shapes, "arrow");
    expect(lines.some((line) => ends(line).join() === "entity-0,relationship-0")).toBe(true);
    expect(lines.some((line) => ends(line).join() === "relationship-0,entity-1")).toBe(true);
    expect(lines.some((line) => ends(line).join() === "relationship-1,entity-2")).toBe(true);
    for (const line of lines) expect(line).toMatchObject({ startArrowhead: null, endArrowhead: null, roughness: 0 });
    const texts = ofType(shapes, "text").map((shape) => ("text" in shape ? shape.text : ""));
    expect(texts).toEqual(["1", "N", "1", "N"]);
  });

  test("lines end on the outlines, not inside the shapes", () => {
    const shapes = canvasOfEntities(actors("Member", "Librarian"));
    const byId = (id: string) => placed(shapes.find((shape) => placed(shape).id === id)!);
    for (const line of ofType(shapes, "arrow")) {
      const { x, y, points } = placed(line);
      const [from, to] = [points[0], points.at(-1)!].map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
      for (const [point, id] of [
        [from, ends(line)[0]!],
        [to, ends(line)[1]!],
      ] as const) {
        const shape = byId(id);
        const inside =
          point.x > shape.x + 1 &&
          point.x < shape.x + shape.width - 1 &&
          point.y > shape.y + 1 &&
          point.y < shape.y + shape.height - 1;
        const onBox = id.startsWith("entity-") && !id.includes("attribute");
        if (onBox) expect(inside).toBe(false);
        else if (id.includes("attribute")) {
          const [a, b] = [shape.width / 2, shape.height / 2];
          const [cx, cy] = [shape.x + a, shape.y + b];
          expect(((point.x - cx) / a) ** 2 + ((point.y - cy) / b) ** 2).toBeCloseTo(1, 1);
        }
      }
    }
  });

  test("three across, the fourth under the third with its attributes below; User and Admin by default", () => {
    const shapes = canvasOfEntities(actors("A", "B", "C", "D", "E"));
    const entities = ofType(shapes, "rectangle").map(placed);
    expect(entities).toHaveLength(maxErEntities);
    expect(new Set(entities.slice(0, 3).map((entity) => entity.y)).size).toBe(1);
    expect(entities[3].x).toBe(entities[2].x);
    expect(entities[3].y).toBeGreaterThan(entities[2].y);
    const fourth = ofType(shapes, "ellipse")
      .map(placed)
      .filter((oval) => oval.id!.startsWith("entity-3-"));
    for (const oval of fourth) expect(oval.y).toBeGreaterThan(entities[3].y + entities[3].height);
    expect(ofType(canvasOfEntities(actors(" ")), "rectangle").map(labelOf)).toEqual(["User", "Admin"]);
  });
});

describe("the canvas's own rules", () => {
  const shape = (id: string, change: Partial<CanvasShape>): CanvasShape => ({
    id,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    isDeleted: false,
    groupIds: [],
    version: 1,
    versionNonce: 1,
    updated: 1,
    ...change,
  });
  const line = (id: string, change: Partial<CanvasShape>) =>
    shape(id, { type: "arrow", width: 0, height: 0, ...change });
  const absolute = (element: CanvasShape) => element.points!.map(([x, y]) => [element.x + x, element.y + y]);

  test("a class part pushed down takes the end of a line fastened to it, the line's other points staying", () => {
    const groupIds = ["class-0-group"];
    const title = shape("title", { groupIds, customData: { stackPart: 0 }, height: 60 }); // grew from 40 to 60
    const part = shape("part", { groupIds, customData: { stackPart: 1 }, y: 40 });
    const other = shape("other", { x: 300, y: 40 });
    const toPart = line("to-part", {
      x: 300,
      y: 60,
      points: [
        [0, 0],
        [-100, 20],
        [-200, 0],
      ],
      startBinding: { elementId: "other" },
      endBinding: { elementId: "part" },
    });
    const fromPart = line("from-part", {
      x: 100,
      y: 60,
      points: [
        [0, 0],
        [200, 0],
      ],
      startBinding: { elementId: "part" },
      endBinding: { elementId: "other" },
    });
    const elbow = line("elbow", { ...fromPart, id: "elbow", elbowed: true });
    const result = restacked([title, part, other, toPart, fromPart, elbow])!;
    const byId = (id: string) => result.find((element) => element.id === id)!;
    expect(byId("part").y).toBe(60);
    expect(absolute(byId("to-part"))).toEqual([
      [300, 60],
      [200, 80],
      [100, 80],
    ]);
    expect(absolute(byId("from-part"))).toEqual([
      [100, 80],
      [300, 60],
    ]);
    expect(byId("from-part").height).toBe(20);
    expect(byId("elbow")).toBe(elbow);
    expect(byId("other")).toBe(other);
  });

  test("text by a line's end follows that end, and stays where it was put by hand", () => {
    const one = line("l1", {
      x: 70,
      y: 10,
      points: [
        [0, 0],
        [100, 0],
      ],
      customData: { line: "r-one" },
    });
    const text = shape("t1", {
      type: "text",
      x: 76,
      y: -12,
      customData: { byLine: { line: "r-one", end: "start", at: [70, 10] } },
    });
    expect(followed([one, text])).toBeNull();
    // The entity moved 30 right and 50 down: the line's start with it.
    const moved = { ...one, x: 100, y: 60, points: [[0, 0] as const, [70, -50] as const] };
    const after = followed([moved, text])!;
    expect(after[1]).toMatchObject({ x: 106, y: 38, customData: { byLine: { at: [100, 60] } } });
    expect(followed([moved, after[1]])).toBeNull();
    // Moved by hand: the line didn't move, so it stays.
    expect(followed([moved, { ...after[1], x: 0, y: 0 }])).toBeNull();
    // Its line deleted, or copied so two share the name: it stays.
    expect(followed([{ ...moved, isDeleted: true }, text])).toBeNull();
    expect(followed([moved, { ...moved, id: "copy" }, text])).toBeNull();
  });

  test("the ER starter's 1 and N follow the lines they sit by", () => {
    const shapes = canvasOfEntities([
      { name: "Member", cases: [] },
      { name: "Book", cases: [] },
    ]);
    const lines = shapes.filter((element) => element.customData?.line);
    expect(lines.map((element) => element.customData?.line)).toEqual(["relationship-0-one", "relationship-0-many"]);
    for (const text of shapes.filter((element) => element.type === "text")) {
      const by = text.customData!.byLine as { line: string; end: "start" | "end"; at: number[] };
      const owner = lines.find((element) => element.customData?.line === by.line) as unknown as CanvasShape;
      const point = absolute(owner)[by.end === "start" ? 0 : owner.points!.length - 1];
      expect(by.at).toEqual(point);
    }
  });
});
