import { describe, expect, test } from "bun:test";

import { newDoc } from "@/lib/project-docs/outlines";
import { keptShare, minKept, minShingles, sampleOf, shingles } from "./fingerprint";
import { reportWith, writing } from "./test-docs";

describe("fingerprints", () => {
  const first = writing(1, 1500);

  test("a new draft has nothing to tell it apart: no sample yet", () => {
    expect(shingles(newDoc("report")).size).toBe(0);
    expect(sampleOf(shingles(reportWith(writing(1, minShingles - 10))))).toBeNull();
  });

  test("the same project grown, fixed or partly rewritten keeps enough of its sample", () => {
    const sample = sampleOf(shingles(reportWith(first)))!;
    expect(sample.length).toBe(256);
    // Twice as long.
    expect(keptShare(sample, shingles(reportWith(`${first} ${writing(7, 1500)}`)))).toBeGreaterThan(0.95);
    // Half of it rewritten.
    const half = first.split(" ").slice(0, 750).join(" ");
    expect(keptShare(sample, shingles(reportWith(`${half} ${writing(8, 750)}`)))).toBeGreaterThan(minKept);
  });

  test("another group's report keeps next to none of it", () => {
    const sample = sampleOf(shingles(reportWith(first)))!;
    expect(keptShare(sample, shingles(reportWith(writing(2, 1500))))).toBeLessThan(0.05);
  });

  test("markup, case and punctuation don't change the fingerprint", () => {
    const plain = shingles(reportWith("The system stores each student's record and its marks safely"));
    const marked = shingles(reportWith("The **system** stores each Student's record, and its *marks* safely."));
    expect([...marked]).toEqual([...plain]);
  });
});
