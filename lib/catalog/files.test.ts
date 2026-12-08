import { describe, expect, test } from "bun:test";

import { checkFileSet } from "./files";

const pdf = { mimeType: "application/pdf", sizeBytes: 1_000_000 };
const jpg = { mimeType: "image/jpeg", sizeBytes: 500_000 };

describe("checkFileSet", () => {
  test("accepts one PDF or a set of images", () => {
    expect(checkFileSet([pdf])).toEqual({ ok: true, kind: "pdf" });
    expect(checkFileSet([jpg, jpg, { mimeType: "image/webp", sizeBytes: 10 }])).toEqual({ ok: true, kind: "image" });
  });

  test("rejects empty, mixed and multi-PDF sets", () => {
    expect(checkFileSet([]).ok).toBe(false);
    expect(checkFileSet([pdf, jpg]).ok).toBe(false);
    expect(checkFileSet([pdf, pdf]).ok).toBe(false);
  });

  test("rejects other types and oversize files", () => {
    expect(checkFileSet([{ mimeType: "image/gif", sizeBytes: 10 }]).ok).toBe(false);
    expect(checkFileSet([{ ...pdf, sizeBytes: 33 * 1024 * 1024 }]).ok).toBe(false);
    expect(checkFileSet([{ ...jpg, sizeBytes: 9 * 1024 * 1024 }]).ok).toBe(false);
    expect(checkFileSet(Array.from({ length: 31 }, () => jpg)).ok).toBe(false);
  });
});
