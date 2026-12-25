import { describe, expect, test } from "bun:test";

import { figureBlock, textBlock } from "@/lib/project-docs/model";
import { newDoc } from "@/lib/project-docs/outlines";
import { readZip, replaceZipEntries } from "@/lib/project-docs/stored-zip";
import { buildWordFile } from "./word";

describe("the Word file built on the server", () => {
  test("pictures go in as stand-ins the browser swaps for the real ones", async () => {
    const doc = newDoc("report");
    const figure = { ...figureBlock("The login screen"), imageId: "shot-1" };
    doc.sections[0]!.blocks = [textBlock("The system has a login screen."), figure];
    const { file, media } = await buildWordFile(doc, [{ id: "shot-1", type: "png", width: 800, height: 600 }]);

    expect(Object.values(media)).toEqual(["shot-1"]);
    const [entry] = Object.keys(media);
    const real = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const filled = replaceZipEntries(file, new Map([[entry!, real]]));
    const stored = readZip(filled).find((zipEntry) => zipEntry.name === entry)!;
    expect(stored.method).toBe(0);
    expect([...stored.data]).toEqual([...real]);
    // Everything else is still there.
    expect(readZip(filled).map((zipEntry) => zipEntry.name)).toEqual(readZip(file).map((zipEntry) => zipEntry.name));
  });

  test("a stamp goes in every section's header", async () => {
    const { file } = await buildWordFile(newDoc("report"), [], "STAGING - NOT FOR SUBMISSION");
    const headers = readZip(file).filter((entry) => /^word\/header\d+\.xml$/.test(entry.name));
    expect(headers.length).toBeGreaterThan(1);
    const { file: plain } = await buildWordFile(newDoc("report"), []);
    expect(readZip(plain).some((entry) => /^word\/header\d+\.xml$/.test(entry.name))).toBe(false);
  });
});
