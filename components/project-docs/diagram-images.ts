import type { StoredImage } from "@/lib/project-docs/images";
import type { ProjectDoc, Section } from "@/lib/project-docs/model";
import { drawingOf } from "@/lib/project-docs/canvas";
import { diagramImageKey, drawUseCases } from "@/lib/project-docs/use-case";

/*
 * The Word file holds each drawn diagram as SVG, plus a PNG of it for readers
 * that don't show SVG (older Word, some previewers); a canvas drawing goes in
 * as the PNG alone (lib/project-docs/docx.ts). The browser draws those PNGs
 * here, at download time.
 */

/** Pixels per CSS pixel: 3× is about 290 dpi printed. */
const SCALE = 3;

async function svgToPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * SCALE;
    canvas.height = height * SCALE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D canvas");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The canvas gave no PNG");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The images for the Word file plus a PNG of every drawn diagram (by
 * diagramImageKey), and how many couldn't be drawn: those are left out, and
 * Word says where they go instead.
 */
export async function withDiagramImages(
  doc: ProjectDoc,
  images: ReadonlyMap<string, StoredImage>,
): Promise<{ images: ReadonlyMap<string, StoredImage>; failed: number }> {
  const diagrams: { id: string; svg: string; width: number; height: number }[] = [];
  const walk = (sections: Section[]) => {
    for (const section of sections) {
      for (const block of section.blocks) {
        if (block.type !== "figure" || block.gantt) continue;
        const drawing = drawingOf(block);
        if (drawing) {
          const { svg, width, height } = drawing;
          diagrams.push({ id: block.id, svg, width, height });
        } else if (block.diagram?.kind === "useCase") {
          diagrams.push({ id: block.id, ...drawUseCases(block.diagram, doc.details.title) });
        }
      }
      walk(section.children);
    }
  };
  walk(doc.sections);
  if (diagrams.length === 0) return { images, failed: 0 };
  const all = new Map(images);
  let failed = 0;
  await Promise.all(
    diagrams.map(async (diagram) => {
      try {
        const data = await svgToPng(diagram.svg, diagram.width, diagram.height);
        const key = diagramImageKey(diagram.id);
        all.set(key, {
          id: key,
          type: "png",
          width: diagram.width * SCALE,
          height: diagram.height * SCALE,
          data,
        });
      } catch (error) {
        failed++;
        console.error("Couldn't draw a diagram for Word", error);
      }
    }),
  );
  return { images: all, failed };
}
