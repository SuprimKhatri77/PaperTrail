import { describe, expect, test } from "bun:test";

import { resourceContextLabel } from "./format";

describe("resourceContextLabel", () => {
  test("university subjects show the path through the program and term", () => {
    expect(
      resourceContextLabel({
        subject: { name: "Microprocessor", term: 1 },
        program: { shortName: "BCA", name: "Bachelor of Computer Application", termSystem: "semester" },
        university: { shortName: "PU", name: "Pokhara University" },
        schoolClass: null,
      }),
    ).toBe("PU · BCA · Semester 1 · Microprocessor");
  });

  test("school subjects show the class", () => {
    expect(
      resourceContextLabel({
        subject: { name: "Science", term: null },
        program: null,
        university: null,
        schoolClass: { name: "Class 10" },
      }),
    ).toBe("Class 10 · Science");
  });
});
