import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, canvasScale } from "./canvas";
import type { UseCaseDiagram } from "./model";
import { layOutUseCases } from "./use-case";

/*
 * A use case diagram as shapes for the canvas (components/project-docs/
 * diagram-canvas.tsx), where the student can change it freely: the same
 * layout as the drawn diagram (lib/project-docs/use-case.ts), as Excalidraw
 * element skeletons. Each case's name sits inside its oval and the lines are
 * fastened to the ovals, so moving an oval takes its name and lines along;
 * each actor's figure and name are grouped, to move as one.
 *
 * Only the type comes from Excalidraw here: the browser turns these into
 * elements with its convertToExcalidrawElements.
 */

const LABEL_FONT_SIZE = 12;

/** How every shape starts: thin black lines, no sketchiness, like the drawn diagram. */
const style = {
  strokeColor: "#000000",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 1,
  roughness: 0,
  roundness: null,
} as const;

type Point = { x: number; y: number };
const at = (value: number) => Math.round(value * canvasScale * 10) / 10;
const scaled = (point: Point): Point => ({ x: at(point.x), y: at(point.y) });

/** A line through `points` (absolute), as Excalidraw keeps one: a start and points relative to it. */
function path(points: Point[]) {
  const [start] = points;
  return { x: start.x, y: start.y, points: points.map((point) => [point.x - start.x, point.y - start.y] as const) };
}

/** The start, middle and end of a layout path: "M x y L x y" or "M x y C x y x y x y". */
function pathPoints(d: string): Point[] {
  const numbers = (d.match(/-?\d+\.?\d*(e-?\d+)?/g) ?? []).map(Number);
  const point = (index: number) => ({ x: numbers[index * 2], y: numbers[index * 2 + 1] });
  if (/C/.test(d) && numbers.length >= 8) {
    const [start, first, second, end] = [point(0), point(1), point(2), point(3)];
    // The cubic's middle (t = ½), for the canvas's curve to pass through.
    const middle = {
      x: (start.x + 3 * first.x + 3 * second.x + end.x) / 8,
      y: (start.y + 3 * first.y + 3 * second.y + end.y) / 8,
    };
    return [start, middle, end];
  }
  return [point(0), point(1)];
}

/**
 * The diagram's shapes for the canvas. Free-standing text is placed by its
 * middle (`x` is where it's centred): only the browser can measure it, so
 * the canvas moves it left by half its width once it has.
 */
export function canvasOfUseCases(diagram: UseCaseDiagram, title: string): ExcalidrawElementSkeleton[] {
  const layout = layOutUseCases(diagram, title);
  const shapes: ExcalidrawElementSkeleton[] = [];
  const { box } = layout;

  shapes.push({
    ...style,
    type: "rectangle",
    id: "system",
    x: at(box.x),
    y: at(box.y),
    width: at(box.width),
    height: at(box.height),
    label: {
      text: box.title.join(" "),
      fontSize: canvasFontSize,
      fontFamily: canvasFont,
      verticalAlign: "top",
      strokeColor: style.strokeColor,
    },
  });

  const caseId = (id: string) => `case-${id}`;
  for (const link of layout.links) {
    shapes.push({
      ...style,
      type: "arrow",
      ...path([scaled(link.from), scaled(link.to)]),
      startArrowhead: null,
      endArrowhead: null,
      end: { id: caseId(link.case) },
    });
  }

  for (const relation of layout.relations) {
    const points = pathPoints(relation.line).map(scaled);
    shapes.push({
      ...style,
      type: "arrow",
      ...path(points),
      strokeStyle: "dashed",
      roundness: points.length > 2 ? { type: 2 } : null,
      endArrowhead: "arrow",
      start: { id: caseId(diagram.relations.find((item) => item.id === relation.id)!.from) },
      end: { id: caseId(diagram.relations.find((item) => item.id === relation.id)!.to) },
      label: {
        text: relation.kind === "include" ? "«include»" : "«extend»",
        fontSize: LABEL_FONT_SIZE,
        fontFamily: canvasFont,
        strokeColor: style.strokeColor,
      },
    });
  }

  for (const oval of layout.cases) {
    shapes.push({
      ...style,
      type: "ellipse",
      id: caseId(oval.id),
      x: at(oval.cx - oval.rx),
      y: at(oval.cy - oval.ry),
      width: at(oval.rx * 2),
      height: at(oval.ry * 2),
      backgroundColor: "#ffffff",
      label: {
        text: oval.lines.join(" "),
        fontSize: canvasFontSize,
        fontFamily: canvasFont,
        strokeColor: style.strokeColor,
      },
    });
  }

  for (const person of layout.actors) {
    const group = [`actor-${person.id}`];
    const { x, top } = person;
    const line = (...points: Point[]) =>
      shapes.push({ ...style, type: "line", groupIds: group, ...path(points.map(scaled)) });
    shapes.push({
      ...style,
      type: "ellipse",
      groupIds: group,
      x: at(x - 8),
      y: at(top),
      width: at(16),
      height: at(16),
      backgroundColor: "#ffffff",
    });
    line({ x, y: top + 16 }, { x, y: top + 38 });
    line({ x: x - 15, y: top + 22 }, { x: x + 15, y: top + 22 });
    line({ x: x - 12, y: top + 54 }, { x, y: top + 38 }, { x: x + 12, y: top + 54 });
    shapes.push({
      type: "text",
      groupIds: group,
      x: at(x),
      y: at(top + 58),
      text: person.lines.join("\n"),
      textAlign: "center",
      fontSize: canvasFontSize,
      fontFamily: canvasFont,
      strokeColor: style.strokeColor,
    });
  }
  return shapes;
}
