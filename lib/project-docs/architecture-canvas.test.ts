import { describe, expect, test } from "bun:test";

import { architectureServices, canvasOfArchitecture, maxArchitectureClients, systemName } from "./architecture-canvas";
import { diagramCaptions } from "./diagram-captions";
import { canvasElementTypes } from "./model";

type Shape = ReturnType<typeof canvasOfArchitecture>[number];
type Placed = { id?: string; x: number; y: number; width: number; height: number };
const placed = (shape: Shape) => shape as unknown as Placed;
const textOf = (shape: Shape) =>
  "label" in shape && shape.label ? shape.label.text : "text" in shape ? (shape.text as string) : undefined;
const ends = (arrow: Shape) => [
  "start" in arrow && arrow.start && "id" in arrow.start ? arrow.start.id : undefined,
  "end" in arrow && arrow.end && "id" in arrow.end ? arrow.end.id : undefined,
];

const actors = [
  { name: "Admin", cases: ["Manage users"] },
  { name: "Student", cases: ["Borrow a book"] },
];

describe("the system architecture starter", () => {
  test("draws only what the canvas keeps, and each arrow's ends are shapes in the drawing", () => {
    const shapes = canvasOfArchitecture("Library System", actors);
    const ids = shapes.map((shape) => placed(shape).id).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    for (const shape of shapes) {
      expect(canvasElementTypes as readonly string[]).toContain(shape.type);
      if (shape.type === "arrow") for (const id of ends(shape)) expect(ids).toContain(id!);
    }
  });

  test("a client and a module for each actor, the server named for the system, the database and services", () => {
    const texts = canvasOfArchitecture("QueueUp - Multi-Tenant Queue Platform", actors).map(textOf);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Admin\n(Web Browser)",
        "Student\n(Web Browser)",
        "QueueUp: Application Server",
        "Authentication",
        "Admin Module",
        "Student Module",
        "Database",
        architectureServices,
        "HTTPS",
        "Queries",
        "API calls",
      ]),
    );
  });

  test("User and Admin when no one is named yet, and at most three clients", () => {
    const texts = canvasOfArchitecture("", [{ name: " ", cases: [] }]).map(textOf);
    expect(texts).toContain("User\n(Web Browser)");
    expect(texts).toContain("Application Server");
    const many = canvasOfArchitecture(
      "",
      ["A", "B", "C", "D"].map((name) => ({ name, cases: [] })),
    );
    expect(many.filter((shape) => /Web Browser/.test(textOf(shape) ?? "")).length).toBe(maxArchitectureClients);
  });

  test("the clients sit inside the drawing's width, above the server", () => {
    const shapes = canvasOfArchitecture("", actors);
    const server = placed(shapes.find((shape) => placed(shape).id === "server")!);
    for (const client of shapes.filter((shape) => /^client-/.test(placed(shape).id ?? "")).map(placed)) {
      expect(client.x).toBeGreaterThanOrEqual(server.x);
      expect(client.x + client.width).toBeLessThanOrEqual(server.x + server.width);
      expect(client.y + client.height).toBeLessThan(server.y);
    }
  });

  test("the system's name is the title's short name, or none", () => {
    expect(systemName("QueueUp - Multi-Tenant Digital Queue Management Platform")).toBe("QueueUp");
    expect(systemName("“Hamro Pasal”: an online store")).toBe("Hamro Pasal");
    expect(systemName("An Online Library Management System for Small Colleges in Nepal")).toBe("");
  });

  test("a System Architecture figure is offered it", () => {
    expect(diagramCaptions.architecture.test("System Architecture")).toBe(true);
    expect(diagramCaptions.architecture.test("Architectural Design")).toBe(true);
    expect(diagramCaptions.architecture.test("Data Flow Diagram")).toBe(false);
  });
});
