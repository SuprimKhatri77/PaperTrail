import { expect, test } from "bun:test";

import { looksLike } from "./sniff";

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((value) => (typeof value === "string" ? [...value].map((c) => c.charCodeAt(0)) : [value])),
  );

test("recognises each allowed type by its first bytes", () => {
  expect(looksLike("application/pdf", bytes("%PDF-1.7"))).toBe(true);
  expect(looksLike("image/jpeg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
  expect(looksLike("image/png", bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))).toBe(true);
  expect(looksLike("image/webp", bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe(true);
});

test("turns away a file dressed as another type, and any other type", () => {
  expect(looksLike("application/pdf", bytes("<html><script>"))).toBe(false);
  expect(looksLike("image/png", bytes(0xff, 0xd8, 0xff))).toBe(false);
  expect(looksLike("image/webp", bytes("RIFF", 0, 0, 0, 0, "WAVE"))).toBe(false);
  expect(looksLike("text/html", bytes("%PDF-"))).toBe(false);
});
