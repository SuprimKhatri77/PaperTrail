import { describe, expect, test } from "bun:test";

import { sessionLabel, sessionRank } from "./sessions";

describe("exam sessions", () => {
  test("Spring before Fall, an old-course sitting after its twin, anything else last", () => {
    const sessions = ["Model question", "Fall (Old)", "Fall", "Spring (Old)", "Spring"];
    expect(sessions.sort((a, b) => sessionRank(a) - sessionRank(b))).toEqual([
      "Spring",
      "Spring (Old)",
      "Fall",
      "Fall (Old)",
      "Model question",
    ]);
  });

  test("spells out the old course", () => {
    expect(sessionLabel("Fall (Old)")).toBe("Fall, old course");
    expect(sessionLabel("Spring")).toBe("Spring");
  });
});
