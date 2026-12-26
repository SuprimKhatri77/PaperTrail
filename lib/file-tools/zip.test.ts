import { describe, expect, test } from "bun:test";

import { crc32, zip } from "./zip";

/** Reads a stored zip back by its central directory, as an unzip tool does, checking each file's CRC. */
function readZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files: { name: string; text: string; utf8: boolean }[] = [];
  for (let index = 0; index < count; index++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const flags = view.getUint16(at + 8, true);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const localNameLength = view.getUint16(local + 26, true);
    const data = bytes.subarray(local + 30 + localNameLength, local + 30 + localNameLength + size);
    expect(crc32(data)).toBe(crc);
    files.push({ name, text: new TextDecoder().decode(data), utf8: (flags & 0x0800) !== 0 });
    at += 46 + nameLength;
  }
  return files;
}

describe("zip", () => {
  test("crc32 of a known string", () => expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926));

  test("every file reads back by its central directory, with UTF-8 names", () => {
    const encoder = new TextEncoder();
    const bytes = zip([
      { name: "photo-compressed.jpg", bytes: encoder.encode("first file") },
      { name: "फोटो (2).png", bytes: encoder.encode("second, with a Nepali name") },
      { name: "empty.txt", bytes: new Uint8Array() },
    ]);
    expect(readZip(bytes)).toEqual([
      { name: "photo-compressed.jpg", text: "first file", utf8: true },
      { name: "फोटो (2).png", text: "second, with a Nepali name", utf8: true },
      { name: "empty.txt", text: "", utf8: true },
    ]);
  });
});
