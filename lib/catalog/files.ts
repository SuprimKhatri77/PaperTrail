import { uploadLimits } from "./schemas";

type FileLike = { mimeType: string; sizeBytes: number };

export type FileSetCheck =
  | { ok: true; kind: "pdf" | "image" }
  | { ok: false; error: string };

const isPdf = (file: FileLike) => uploadLimits.pdfMimeTypes.includes(file.mimeType as "application/pdf");
const isImage = (file: FileLike) =>
  (uploadLimits.imageMimeTypes as readonly string[]).includes(file.mimeType);

/** A resource holds exactly one PDF, or 1–30 images shown as pages. */
export function checkFileSet(files: FileLike[]): FileSetCheck {
  if (files.length === 0) return { ok: false, error: "Add a PDF or at least one image." };

  if (files.some(isPdf)) {
    if (files.length > 1) {
      return { ok: false, error: "Upload a single PDF, or images only. Not both, and not two PDFs." };
    }
    if (files[0].sizeBytes > uploadLimits.pdfMaxBytes) {
      return { ok: false, error: "The PDF is larger than 32 MB." };
    }
    return { ok: true, kind: "pdf" };
  }

  if (!files.every(isImage)) {
    return { ok: false, error: "Only PDF, JPG, PNG and WebP files can be uploaded." };
  }
  if (files.length > uploadLimits.maxImagesPerResource) {
    return { ok: false, error: `Use at most ${uploadLimits.maxImagesPerResource} images.` };
  }
  if (files.some((file) => file.sizeBytes > uploadLimits.imageMaxBytes)) {
    return { ok: false, error: "Each image must be 8 MB or smaller." };
  }
  return { ok: true, kind: "image" };
}
