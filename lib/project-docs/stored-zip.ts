/*
 * Editing the text files inside a zip whose entries are stored, not compressed: what pptxgenjs writes (it calls
 * JSZip with its default, STORE). That's how the PowerPoint download gets what pptxgenjs has no option for (a
 * bullet's colour) without a zip library of its own: the entries are read from the central directory, the edited
 * ones get their new size and CRC, and the rest are copied byte for byte.
 */

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 a zip keeps for each entry, to check its bytes. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** One entry of a zip, as its central directory gives it: `data` is its raw bytes, `size` once uncompressed. */
export type ZipEntry = { name: string; method: number; data: Uint8Array; crc: number; size: number };

const signatures = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 };

/** The entries of a zip, in their order: each one's name, compression method (0 is stored), raw bytes and CRC. */
export function readZip(zip: Uint8Array): ZipEntry[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // The end record sits in the last 22 bytes, plus a comment of up to 64 KiB.
  let end = -1;
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === signatures.end) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error("Not a zip: no end of central directory.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries: ZipEntry[] = [];
  const text = new TextDecoder();
  for (let index = 0; index < count; index++) {
    if (view.getUint32(at, true) !== signatures.central) throw new Error("A broken zip: bad central directory.");
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = text.decode(zip.subarray(at + 46, at + 46 + nameLength));
    if (view.getUint32(local, true) !== signatures.local) throw new Error("A broken zip: bad local header.");
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.push({ name, method, data: zip.subarray(start, start + packed), crc, size });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

/** A zip of the entries, each with its own method, bytes, CRC and size. */
function writeZip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const names = entries.map((entry) => encoder.encode(entry.name));
  const localSize = entries.reduce((sum, entry, index) => sum + 30 + names[index].length + entry.data.length, 0);
  const centralSize = entries.reduce((sum, _, index) => sum + 46 + names[index].length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];
  let at = 0;
  entries.forEach((entry, index) => {
    offsets.push(at);
    view.setUint32(at, signatures.local, true);
    view.setUint16(at + 4, 20, true); // version needed: 2.0
    view.setUint16(at + 6, 0x0800, true); // UTF-8 names
    view.setUint16(at + 8, entry.method, true);
    view.setUint32(at + 14, entry.crc, true);
    view.setUint32(at + 18, entry.data.length, true);
    view.setUint32(at + 22, entry.size, true);
    view.setUint16(at + 26, names[index].length, true);
    out.set(names[index], at + 30);
    out.set(entry.data, at + 30 + names[index].length);
    at += 30 + names[index].length + entry.data.length;
  });
  const central = at;
  entries.forEach((entry, index) => {
    view.setUint32(at, signatures.central, true);
    view.setUint16(at + 4, 20, true);
    view.setUint16(at + 6, 20, true);
    view.setUint16(at + 8, 0x0800, true);
    view.setUint16(at + 10, entry.method, true);
    view.setUint32(at + 16, entry.crc, true);
    view.setUint32(at + 20, entry.data.length, true);
    view.setUint32(at + 24, entry.size, true);
    view.setUint16(at + 28, names[index].length, true);
    view.setUint32(at + 42, offsets[index], true);
    out.set(names[index], at + 46);
    at += 46 + names[index].length;
  });
  view.setUint32(at, signatures.end, true);
  view.setUint16(at + 8, entries.length, true);
  view.setUint16(at + 10, entries.length, true);
  view.setUint32(at + 12, at - central, true);
  view.setUint32(at + 16, central, true);
  return out;
}

/**
 * The zip with some of its stored text files changed: `editFor` gets each entry's name and returns how to change its
 * text, or undefined to leave it (so pictures are never decoded). A compressed entry is always copied as it is.
 */
export function editStoredZip(
  zip: Uint8Array,
  editFor: (name: string) => ((text: string) => string) | undefined,
): Uint8Array<ArrayBuffer> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  return writeZip(
    readZip(zip).map((entry) => {
      const edit = entry.method === 0 ? editFor(entry.name) : undefined;
      if (!edit) return entry;
      const data = encoder.encode(edit(decoder.decode(entry.data)));
      return { ...entry, data, crc: crc32(data), size: data.length };
    }),
  );
}

/**
 * The zip with some entries' bytes replaced, by name, each stored as it is (pictures are compressed already): how the
 * browser puts the real pictures into the Word file the server built with stand-ins (lib/codes/word.ts).
 */
export function replaceZipEntries(
  zip: Uint8Array,
  replacements: ReadonlyMap<string, Uint8Array>,
): Uint8Array<ArrayBuffer> {
  return writeZip(
    readZip(zip).map((entry) => {
      const data = replacements.get(entry.name);
      return data ? { ...entry, method: 0, data, crc: crc32(data), size: data.length } : entry;
    }),
  );
}
