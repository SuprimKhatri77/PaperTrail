import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

import { canvasFont, canvasFontSize, starterStyle } from "./canvas";
import type { DiagramActor } from "./use-case";

/*
 * The system architecture a System Design chapter starts from on the canvas (components/project-docs/
 * diagram-canvas.tsx), in three tiers: a client for each actor of the document's use case diagrams, the application
 * server with a module for each (and logging in), and the database and outside services it talks to, joined by
 * labelled arrows. The student renames the parts for their own system. Only the type comes from Excalidraw here:
 * the browser turns these into elements with its convertToExcalidrawElements.
 */

type Shapes = ExcalidrawElementSkeleton[];
type Point = { x: number; y: number };
type Box = { x: number; y: number; width: number; height: number };

/** Most clients (and so modules) the starter draws, one per actor. */
export const maxArchitectureClients = 3;
/** Clients when the document names no one yet. */
const defaultActors = ["User", "Admin"];
export const architectureServices = "External Services\n(Email, SMS, Payment)";

const style = starterStyle;
const LINE_TEXT = 12;
const LINE_HEIGHT = canvasFontSize * 1.25;
const CLIENT = { width: 170, height: 64 };
const MODULE = { width: 160, height: 50 };
const GAP = 30;
const TIER_GAP = 100;
const SERVER_HEAD = 56;
const DATABASE = { width: 150, height: 110 };
const SERVICES = { width: 210, height: 70 };

const round = (value: number) => Math.round(value * 10) / 10;

const label = (text: string, extra: object = {}) => ({
  text,
  fontSize: canvasFontSize,
  fontFamily: canvasFont,
  strokeColor: style.strokeColor,
  ...extra,
});

/** A line through `points`, as Excalidraw keeps one: a start and points relative to it. */
function path(...points: Point[]) {
  const [start] = points;
  return {
    x: round(start.x),
    y: round(start.y),
    points: points.map((point) => [round(point.x - start.x), round(point.y - start.y)] as const),
  };
}

/**
 * A database: a cylinder with `name` in it, grouped. The top rim is an ellipse with the id `id` (for arrows to
 * fasten to); the bottom rim's front half is a curve through five points of it.
 */
export function cylinder(box: Box, name: string, id = "database"): Shapes {
  const groupIds = [`${id}-group`];
  const { x, y, width, height } = box;
  const rim = Math.round(width / 5);
  const bottom = y + height - rim / 2;
  const line = (...points: Point[]) => ({ ...style, type: "line", groupIds, ...path(...points) }) as const;
  const lines = name.split("\n").length;
  return [
    { ...style, type: "ellipse", id, groupIds, x, y, width, height: rim, backgroundColor: "#ffffff" },
    line({ x, y: y + rim / 2 }, { x, y: bottom }),
    line({ x: x + width, y: y + rim / 2 }, { x: x + width, y: bottom }),
    {
      ...line(
        ...[0, 1, 2, 3, 4].map((step) => {
          const angle = (step * Math.PI) / 4;
          return { x: x + width / 2 - (width / 2) * Math.cos(angle), y: bottom + (rim / 2) * Math.sin(angle) };
        }),
      ),
      roundness: { type: 2 },
    },
    {
      type: "text",
      text: name,
      groupIds,
      x: x + width / 2,
      y: round(y + (rim + height) / 2 - (lines * LINE_HEIGHT) / 2),
      fontSize: canvasFontSize,
      fontFamily: canvasFont,
      strokeColor: style.strokeColor,
      textAlign: "center",
    },
  ];
}

/** "QueueUp - Multi-Tenant Queue Platform" → "QueueUp"; nothing, or too long a name, → "". */
export function systemName(title: string) {
  const name = title
    .split(/\s[-–—:|]\s|:\s/)[0]
    .replace(/^\s*["“]|["”]\s*$/g, "")
    .trim();
  return name.length <= 32 ? name : "";
}

/** A two-way arrow from `from` to `to`, fastened to the shapes `start` and `end`, with `name` on it. */
const link = (
  from: Point,
  to: Point,
  start: string,
  end: string,
  name: string,
  options: Partial<{ oneWay: boolean; dashed: boolean }> = {},
): ExcalidrawElementSkeleton => ({
  ...style,
  type: "arrow",
  ...path(from, to),
  startArrowhead: options.oneWay ? null : "arrow",
  endArrowhead: "arrow",
  ...(options.dashed ? { strokeStyle: "dashed" } : {}),
  start: { id: start },
  end: { id: end },
  label: label(name, { fontSize: LINE_TEXT }),
});

/** Centres `count` boxes `width` wide, `gap` apart, on `middle`: their left edges. */
const row = (count: number, width: number, gap: number, middle: number) =>
  Array.from({ length: count }, (_, index) => middle - (count * width + (count - 1) * gap) / 2 + index * (width + gap));

export function canvasOfArchitecture(title: string, actors: DiagramActor[]): Shapes {
  const named = actors.map((actor) => actor.name.trim()).filter(Boolean);
  const people = [...new Set(named.length > 0 ? named : defaultActors)].slice(0, maxArchitectureClients);
  const modules = ["Authentication", ...people.map((name) => `${name} Module`)];
  const name = systemName(title);

  const modulesWidth = modules.length * MODULE.width + (modules.length - 1) * (GAP - 10);
  const clientsWidth = people.length * CLIENT.width + (people.length - 1) * GAP;
  const width = Math.max(modulesWidth + 60, clientsWidth, DATABASE.width + SERVICES.width + 3 * GAP);
  const middle = width / 2;
  const shapes: Shapes = [];

  // The clients: one for each actor, each in a web browser.
  const clientsTop = 0;
  const clients = row(people.length, CLIENT.width, GAP, middle).map((x, index) => {
    const id = `client-${index}`;
    shapes.push({
      ...style,
      type: "rectangle",
      id,
      x: round(x),
      y: clientsTop,
      ...CLIENT,
      backgroundColor: "#ffffff",
      label: label(`${people[index]}\n(Web Browser)`),
    });
    return { id, x, width: CLIENT.width };
  });

  // The application server, its modules inside it.
  const server = {
    x: 0,
    y: clientsTop + CLIENT.height + TIER_GAP,
    width,
    height: SERVER_HEAD + MODULE.height + 30,
  };
  shapes.push({
    ...style,
    type: "rectangle",
    id: "server",
    ...server,
    backgroundColor: "#ffffff",
    label: label(name ? `${name}: Application Server` : "Application Server", { verticalAlign: "top" }),
  });
  row(modules.length, MODULE.width, GAP - 10, middle).forEach((x, index) => {
    shapes.push({
      ...style,
      type: "rectangle",
      id: `module-${index}`,
      x: round(x),
      y: server.y + SERVER_HEAD,
      ...MODULE,
      backgroundColor: "#ffffff",
      label: label(modules[index]),
    });
  });

  for (const client of clients) {
    const x = client.x + client.width / 2;
    shapes.push(link({ x, y: clientsTop + CLIENT.height }, { x, y: server.y }, client.id, "server", "HTTPS"));
  }

  // The database below the server, the outside services beside it.
  const tierTop = server.y + server.height + TIER_GAP;
  const [databaseX, servicesX] = row(2, Math.max(DATABASE.width, SERVICES.width), 3 * GAP, middle);
  const database = { x: databaseX + (SERVICES.width - DATABASE.width) / 2, y: tierTop, ...DATABASE };
  shapes.push(...cylinder(database, "Database"));
  const databaseMiddle = database.x + database.width / 2;
  shapes.push(
    link(
      { x: databaseMiddle, y: server.y + server.height },
      { x: databaseMiddle, y: tierTop },
      "server",
      "database",
      "Queries",
    ),
  );
  const services = { x: servicesX, y: tierTop + (DATABASE.height - SERVICES.height) / 2, ...SERVICES };
  shapes.push({
    ...style,
    type: "rectangle",
    id: "services",
    ...services,
    strokeStyle: "dashed",
    backgroundColor: "#ffffff",
    label: label(architectureServices),
  });
  const servicesMiddle = services.x + services.width / 2;
  shapes.push(
    link(
      { x: servicesMiddle, y: server.y + server.height },
      { x: servicesMiddle, y: services.y },
      "server",
      "services",
      "API calls",
      { dashed: true },
    ),
  );
  return shapes;
}
