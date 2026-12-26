"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

import { mmToPt, pageSizes, type Size } from "./files";
import { transformImage } from "./image-client";
import { placeOnPage, type Orientation, type PageFit } from "./layout";

/*
 * The PDF tools, in the browser: pdf-lib writes PDFs (merge, photos to PDF, the compressed copy) and pdf.js draws
 * pages (compressing). Both load only when a PDF tool first runs, so the other pages stay light.
 */

async function pdfLib() {
  return import("pdf-lib");
}

export class PdfProblem extends Error {}

async function loadForEditing(bytes: ArrayBuffer, name: string) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/encrypt/i.test(message)) {
      throw new PdfProblem(`${name} is password-protected. Open it, save a copy without the password, then add that.`);
    }
    throw new PdfProblem(`${name} couldn't be read as a PDF.`);
  }
}

/** How many pages a PDF has (for the merge list and page ranges). */
export async function pdfPageCount(file: Blob & { name?: string }) {
  const doc = await loadForEditing(await file.arrayBuffer(), file.name ?? "This file");
  return doc.getPageCount();
}

function asPdfBlob(bytes: Uint8Array) {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

/** PDFs joined in order, each keeping only `pages` (1-based, in that order). */
export async function mergePdfs(parts: { file: Blob & { name?: string }; pages: number[] }[]) {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  for (const part of parts) {
    const source = await loadForEditing(await part.file.arrayBuffer(), part.file.name ?? "A file");
    const copied = await out.copyPages(
      source,
      part.pages.map((page) => page - 1),
    );
    copied.forEach((page) => out.addPage(page));
  }
  if (out.getPageCount() === 0) throw new PdfProblem("No pages were picked.");
  return asPdfBlob(await out.save());
}

export type ImagesToPdfOptions = {
  page: PageFit;
  orientation: Orientation;
  /** Millimetres of white around each photo. */
  marginMm: number;
};

/** A4 at 300 dpi is 2480 px on its long side: more pixels than that only make the PDF bigger. */
const PDF_IMAGE_LONG_SIDE = 2480;

/**
 * One page per photo. Each photo is redrawn as JPEG first: that turns phone photos upright (a PDF ignores EXIF
 * orientation), flattens PNG transparency on white, and caps the pixels at print size.
 */
export async function imagesToPdf(
  images: Blob[],
  options: ImagesToPdfOptions,
  onProgress?: (done: number, total: number) => void,
) {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  const margin = mmToPt(options.marginMm);
  const sheet = options.page === "image" ? null : pageSizes[options.page];
  for (let index = 0; index < images.length; index++) {
    const drawn = await transformImage(images[index]!, {
      type: "image/jpeg",
      quality: 0.85,
      size: undefined,
    }).then(async (first) => {
      const long = Math.max(first.width, first.height);
      if (long <= PDF_IMAGE_LONG_SIDE) return first;
      const scale = PDF_IMAGE_LONG_SIDE / long;
      return transformImage(images[index]!, {
        type: "image/jpeg",
        quality: 0.85,
        size: { width: Math.round(first.width * scale), height: Math.round(first.height * scale) },
      });
    });
    const embedded = await out.embedJpg(new Uint8Array(await drawn.blob.arrayBuffer()));
    const { page, box } = placeOnPage({ width: drawn.width, height: drawn.height }, sheet, options.orientation, margin);
    const pdfPage = out.addPage([page.width, page.height]);
    pdfPage.drawImage(embedded, {
      x: box.x,
      y: page.height - box.y - box.height,
      width: box.width,
      height: box.height,
    });
    onProgress?.(index + 1, images.length);
  }
  return asPdfBlob(await out.save());
}

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  if (!lib.GlobalWorkerOptions.workerPort) {
    lib.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
  }
  return lib;
}

/** A PDF opened for drawing pages; `close` frees pdf.js's copy (the document has no destroy of its own). */
export async function openForDrawing(file: Blob): Promise<{ doc: PDFDocumentProxy; close: () => Promise<void> }> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    return { doc: await task.promise, close: () => task.destroy() };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new PdfProblem("This PDF is password-protected. Open it, save a copy without the password, then try that.");
    }
    throw new PdfProblem("This file couldn't be read as a PDF.");
  }
}

/** A small picture of one page (1-based), for lists. */
export async function pageThumbnail(doc: PDFDocumentProxy, pageNumber: number, width = 160): Promise<string> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  const url = canvas.toDataURL("image/jpeg", 0.7);
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  return url;
}

export type PdfStrength = "light" | "balanced" | "strong";

/** Pixels per inch each page is redrawn at, and the JPEG quality. Balanced keeps a scan easy to read on a phone. */
export const pdfStrengths: Record<PdfStrength, { dpi: number; quality: number; label: string; hint: string }> = {
  light: { dpi: 200, quality: 0.8, label: "Light", hint: "Sharpest; for printing" },
  balanced: { dpi: 144, quality: 0.7, label: "Balanced", hint: "Clear on any screen" },
  strong: { dpi: 100, quality: 0.55, label: "Strong", hint: "Smallest; still readable" },
};

/**
 * A smaller copy: every page drawn as a JPEG at the strength's resolution, on pages of the same size. Text stops
 * being selectable (the page is a picture now); for scans, which are pictures already, nothing is lost but bytes.
 */
export async function compressPdf(
  file: Blob,
  strength: PdfStrength,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const { PDFDocument } = await pdfLib();
  const { doc, close } = await openForDrawing(file);
  const { dpi, quality } = pdfStrengths[strength];
  const out = await PDFDocument.create();
  try {
    for (let number = 1; number <= doc.numPages; number++) {
      if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
      const page = await doc.getPage(number);
      const base = page.getViewport({ scale: 1 }); // points
      // Huge pages (posters, maps) would make huge canvases: cap the longer side at 4000 px.
      const scale = Math.min(dpi / 72, 4000 / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new PdfProblem("This browser can't draw the pages.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      if (!blob) throw new PdfProblem("A page couldn't be saved.");
      const image = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const pdfPage = out.addPage([base.width, base.height]);
      pdfPage.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      onProgress?.(number, doc.numPages);
      // Let the page paint the progress between pages.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    await close();
  }
  return asPdfBlob(await out.save());
}

export type { Size };
