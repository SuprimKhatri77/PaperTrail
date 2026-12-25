import { describe, expect, test } from "bun:test";

import { libraryShapes } from "./canvas-library";

describe("libraryShapes", () => {
  const items = libraryShapes();

  test("each shape has a name of its own within its diagram", () => {
    const names = items.map((item) => `${item.diagram}: ${item.name}`);
    expect(new Set(names).size).toBe(names.length);
    expect(items.every((item) => item.shapes.length > 0)).toBe(true);
  });

  test("a shape of several parts is grouped, to move as one", () => {
    for (const item of items.filter((each) => each.shapes.length > 1)) {
      const groups = item.shapes.map((shape) => ("groupIds" in shape ? shape.groupIds?.[0] : undefined));
      expect({ name: item.name, groups: new Set(groups).size, grouped: groups[0] !== undefined }).toEqual({
        name: item.name,
        groups: 1,
        grouped: true,
      });
    }
  });

  test("covers the diagrams a report draws", () => {
    expect([...new Set(items.map((item) => item.diagram))]).toEqual([
      "Use case",
      "ER",
      "Data flow",
      "Flowchart",
      "Class",
      "Activity and state",
      "Sequence",
      "Architecture",
    ]);
  });
});
