import { z } from "zod";

import type { StoredImage } from "./images";
import { imageIdsOf, type ProjectDoc, projectDocSchema } from "./model";
import { type Deck, deckSchema } from "./slides";

/*
 * A draft as one file (.json) the student can keep or open on another device:
 * the document plus the images it uses, base64-encoded. Drafts otherwise live
 * only in the browser that wrote them (storage.ts). A report's file also
 * carries its defense slides, so they move along.
 */

/** Keeps the site's old name (PaperTrail): files saved before the rename carry it. */
const marker = "papertrail-project-doc";

const fileSchema = z.object({
  app: z.literal(marker),
  version: z.literal(1),
  doc: projectDocSchema,
  /**
   * Optional: older files have none, and older code ignores the key. Checked
   * apart (decodeDraft), so slides that don't read as a deck never stop the
   * document from opening.
   */
  slides: z.unknown().optional(),
  images: z.array(
    z.object({
      id: z.string().regex(/^[\w-]{1,64}$/),
      type: z.enum(["png", "jpg"]),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      base64: z.string(),
    }),
  ),
});

function toBase64(data: Uint8Array) {
  let binary = "";
  // In chunks: String.fromCharCode with a whole image would overflow the call stack.
  for (let index = 0; index < data.length; index += 0x8000) {
    binary += String.fromCharCode(...data.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(base64: string) {
  const binary = atob(base64);
  const data = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) data[index] = binary.charCodeAt(index);
  return data;
}

/** Whether the bytes start like a PNG or a JPEG file, as `type` says. */
function isImageData(data: Uint8Array, type: "png" | "jpg") {
  const start = (bytes: number[]) => bytes.every((byte, index) => data[index] === byte);
  return type === "png" ? start([0x89, 0x50, 0x4e, 0x47]) : start([0xff, 0xd8, 0xff]);
}

export function encodeDraft(doc: ProjectDoc, images: ReadonlyMap<string, StoredImage>, slides?: Deck | null): string {
  const used = imageIdsOf(doc).flatMap((id) => {
    const image = images.get(id);
    return image
      ? [{ id, type: image.type, width: image.width, height: image.height, base64: toBase64(image.data) }]
      : [];
  });
  return JSON.stringify({ app: marker, version: 1, doc, ...(slides ? { slides } : {}), images: used });
}

export type DecodedDraft = { doc: ProjectDoc; images: StoredImage[]; slides?: Deck };

/** Reads a draft file; throws an Error with a message for the student when it isn't one. */
export function decodeDraft(text: string): DecodedDraft {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Hernehoraa draft.");
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) {
    const app = (json as { app?: unknown } | null)?.app;
    throw new Error(
      app === marker ? "This draft is damaged or from a newer version." : "That file isn't a Hernehoraa draft.",
    );
  }
  try {
    return {
      doc: parsed.data.doc,
      // A deck that doesn't read is dropped, not fatal: the report is what matters, and the slides can be made again.
      slides: deckSchema.safeParse(parsed.data.slides).data,
      images: parsed.data.images.map(({ base64, ...image }) => {
        const data = fromBase64(base64);
        if (!isImageData(data, image.type)) throw new Error("not an image");
        return { ...image, data };
      }),
    };
  } catch {
    throw new Error("This draft is damaged or from a newer version.");
  }
}

/** "queueup-proposal.json" or "queueup-report.docx" from the title. */
export function draftFileName(doc: ProjectDoc, extension: string) {
  const slug = doc.details.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "project"}-${doc.kind}.${extension}`;
}
