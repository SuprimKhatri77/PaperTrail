import { describe, expect, test } from "bun:test";

import { canvasPrintSize, canvasScale, drawingOf, svgDataUrl } from "./canvas";
import { findGaps } from "./checks";
import { hasContent } from "./edit";
import { proposalHtml } from "./html";
import { maxCanvasElements, maxCanvasSvgLength, projectDocSchema, type Section, type UseCaseDiagram } from "./model";
import { newProposal } from "./outlines";
import { diagramWidth, figureOfUseCases, layOutUseCases, maxDiagramHeight } from "./use-case";
import { canvasOfUseCases } from "./use-case-canvas";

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
