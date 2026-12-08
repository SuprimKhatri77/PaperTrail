import { describe, expect, test } from "bun:test";

import {
  classHref,
  programHref,
  resourceHref,
  subjectHref,
  subjectPathOf,
  termHref,
  universityHref,
} from "./paths";

describe("public paths", () => {
  test("browse pages", () => {
    expect<string>(universityHref("pokhara-university")).toBe("/u/pokhara-university");
    expect<string>(programHref("pu", "bca")).toBe("/u/pu/bca");
    expect<string>(termHref("pu", "bca", "semester", 3)).toBe("/u/pu/bca/semester-3");
    expect<string>(termHref("tu", "bba", "annual", 2)).toBe("/u/tu/bba/year-2");
    expect<string>(classHref("class-12")).toBe("/class/class-12");
  });

  test("subject and resource pages", () => {
    const program = {
      kind: "program",
      university: "pu",
      program: "bca",
      term: "semester-1",
      subject: "microprocessor",
    } as const;
    expect<string>(subjectHref(program)).toBe("/u/pu/bca/semester-1/microprocessor");
    expect<string>(resourceHref(program, "2024-fall")).toBe("/u/pu/bca/semester-1/microprocessor/2024-fall");

    const school = { kind: "class", schoolClass: "class-10", subject: "science" } as const;
    expect<string>(subjectHref(school)).toBe("/class/class-10/science");
    expect<string>(resourceHref(school, "unit-1")).toBe("/class/class-10/science/unit-1");
  });

  test("subjectPathOf picks the parent the joins found", () => {
    expect(
      subjectPathOf({
        subject: { slug: "microprocessor", term: 1 },
        program: { slug: "bca", termSystem: "semester" },
        university: { slug: "pu" },
        schoolClass: null,
      }),
    ).toEqual({
      kind: "program",
      university: "pu",
      program: "bca",
      term: "semester-1",
      subject: "microprocessor",
    });

    expect(
      subjectPathOf({
        subject: { slug: "science", term: null },
        program: null,
        university: null,
        schoolClass: { slug: "class-10" },
      }),
    ).toEqual({ kind: "class", schoolClass: "class-10", subject: "science" });

    expect(
      subjectPathOf({ subject: { slug: "x", term: null }, program: null, university: null, schoolClass: null }),
    ).toBeNull();
  });
});
