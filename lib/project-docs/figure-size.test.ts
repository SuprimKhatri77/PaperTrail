import { describe, expect, test } from "bun:test";

import { ganttFigure } from "./gantt";
import { proposalHtml } from "./html";
import { figureBlock, projectDocSchema, tableBlock } from "./model";
import { newProposal } from "./outlines";
import { figureOfUseCases } from "./use-case";

const drawing = { elements: [], svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', width: 400, height: 300 };

function pagesWith(blocks: ReturnType<typeof newProposal>["sections"][number]["blocks"]) {
  const doc = newProposal("guidelines");
  doc.sections = [{ ...doc.sections[0], blocks, children: [] }];
  return { doc, html: proposalHtml(doc, new Map()) };
}
const figureHtml = (html: string) => html.match(/<figure[^]*?<\/figure>/)?.[0] ?? "";

describe("a drawn diagram's size", () => {
  test("prints at its share of its full size; unset is all of it, as drafts from before had it", () => {
    const full = figureHtml(pagesWith([{ ...figureOfUseCases(), canvas: drawing }]).html);
    expect(full).toContain('data-resize="scale" data-percent="100"');
    expect(full).toContain('width="400" height="300"');

    const { doc, html } = pagesWith([{ ...figureOfUseCases(), canvas: drawing, scale: 55 }]);
    expect(projectDocSchema.safeParse(doc).success).toBe(true);
    expect(figureHtml(html)).toContain('data-percent="55"');
    expect(figureHtml(html)).toContain('width="220" height="165"');
  });

  test("a use case diagram drawn from its lists shrinks the same way", () => {
    const width = (html: string) => Number(figureHtml(html).match(/<svg [^>]*?width="(\d+)"/)?.[1]);
    const full = width(pagesWith([figureOfUseCases()]).html);
    const half = width(pagesWith([{ ...figureOfUseCases(), scale: 50 }]).html);
    expect(half).toBe(Math.round(full / 2));
  });

  test("a picture stays a share of the text width; a figure still to fill has no handles", () => {
    const empty = figureHtml(pagesWith([figureBlock("Login Screen")]).html);
    expect(empty).not.toContain("data-resize");

    const doc = newProposal("guidelines");
    doc.sections = [
      { ...doc.sections[0], blocks: [{ ...figureBlock("Login Screen"), imageId: "shot" }], children: [] },
    ];
    const picture = figureHtml(proposalHtml(doc, new Map([["shot", { url: "blob:shot", width: 800, height: 600 }]])));
    expect(picture).toContain('data-resize="width" data-percent="70"');
  });

  test("a draft file's size out of range isn't taken", () => {
    const { doc } = pagesWith([{ ...figureOfUseCases(), scale: 10 }]);
    expect(projectDocSchema.safeParse(doc).success).toBe(false);
  });
});

describe("a table's and a Gantt chart's text size", () => {
  test("unset, they keep the usual size; set, the table carries it and its cells follow", () => {
    const table = tableBlock("Budget", 2, 2);
    const gantt = ganttFigure();
    const usual = pagesWith([table, gantt]).html;
    expect(usual).toContain("<table><thead>");
    expect(usual).toContain('<table class="pd-gantt"><colgroup>');

    const { doc, html } = pagesWith([
      { ...table, textSize: 10 },
      { ...gantt, textSize: 8 },
    ]);
    expect(projectDocSchema.safeParse(doc).success).toBe(true);
    expect(html).toContain('<table style="font-size:10pt"><thead>');
    expect(html).toContain('<table class="pd-gantt" style="font-size:8pt"><colgroup>');
  });

  test("no smaller than can be read", () => {
    expect(projectDocSchema.safeParse(pagesWith([{ ...tableBlock("Budget", 2, 2), textSize: 8 }]).doc).success).toBe(
      false,
    );
    expect(projectDocSchema.safeParse(pagesWith([{ ...ganttFigure(), textSize: 7 }]).doc).success).toBe(false);
  });
});
