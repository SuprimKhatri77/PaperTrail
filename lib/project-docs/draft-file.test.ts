import { describe, expect, test } from "bun:test";

import { decodeDraft, draftFileName, encodeDraft } from "./draft-file";
import type { StoredImage } from "./images";
import { figureBlock } from "./model";
import { newDoc, newProposal } from "./outlines";
import { slidesFromReport } from "./slides";

function image(id: string, size: number): StoredImage {
  const data = Uint8Array.from({ length: size }, (_, index) => index % 256);
  data.set([0x89, 0x50, 0x4e, 0x47]);
  return { id, type: "png", width: 10, height: 5, data };
}

describe("draft files", () => {
  test("round-trip keeps the document and only the images it uses", () => {
    const doc = newProposal("guidelines");
    doc.details.title = "QueueUp";
    const figure = figureBlock("Use Case Diagram");
    figure.imageId = "used";
    doc.sections[0].blocks.push(figure);
    const images = new Map([
      ["used", image("used", 70_000)],
      ["stale", image("stale", 10)],
    ]);

    const decoded = decodeDraft(encodeDraft(doc, images));
    expect(decoded.doc).toEqual(doc);
    expect(decoded.images.map((item) => item.id)).toEqual(["used"]);
    expect(decoded.images[0].data).toEqual(images.get("used")!.data);
  });

  test("other files get a message a student understands", () => {
    expect(() => decodeDraft("not json")).toThrow("That file isn't a Hernehoraa draft.");
    expect(() => decodeDraft(JSON.stringify({ hello: 1 }))).toThrow("That file isn't a Hernehoraa draft.");
    expect(() => decodeDraft(JSON.stringify({ app: "papertrail-project-doc", version: 2 }))).toThrow(
      "This draft is damaged or from a newer version.",
    );
  });

  test("unsafe ids, broken base64 and non-image bytes are refused", () => {
    const doc = newProposal("guidelines");
    const good = JSON.parse(encodeDraft(doc, new Map()));
    const withSection = structuredClone(good);
    withSection.doc.sections[0].id = 'x"><img src=x onerror=alert(1)>';
    expect(() => decodeDraft(JSON.stringify(withSection))).toThrow("This draft is damaged or from a newer version.");
    const image = { id: "img", type: "png", width: 1, height: 1 };
    for (const base64 of ["%%%not base64", btoa("GIF89a fake")]) {
      expect(() => decodeDraft(JSON.stringify({ ...good, images: [{ ...image, base64 }] }))).toThrow(
        "This draft is damaged or from a newer version.",
      );
    }
  });

  test("file names come from the title", () => {
    const doc = newProposal("classic");
    expect(draftFileName(doc, "json")).toBe("project-proposal.json");
    doc.details.title = "QueueUp - Multi-Tenant Digital Queue Management Platform";
    expect(draftFileName(doc, "docx")).toBe("queueup-multi-tenant-digital-queue-management-platform-proposal.docx");
  });

  test("slides travel in the file, and a file without them still opens", () => {
    const doc = newDoc("report");
    const deck = slidesFromReport(doc);
    expect(decodeDraft(encodeDraft(doc, new Map(), deck)).slides).toEqual(deck);
    const plain = encodeDraft(doc, new Map());
    expect(JSON.parse(plain)).not.toHaveProperty("slides");
    expect(decodeDraft(plain).slides).toBeUndefined();
  });

  test("slides that aren't a deck are dropped, the document still opens", () => {
    const doc = newDoc("report");
    const file = { ...JSON.parse(encodeDraft(doc, new Map())), slides: { version: 1, slides: "nope" } };
    const decoded = decodeDraft(JSON.stringify(file));
    expect(decoded.doc).toEqual(doc);
    expect(decoded.slides).toBeUndefined();
  });
});
