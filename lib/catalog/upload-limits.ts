/**
 * Upload limits shared by the uploader UI and the server. In a file of their
 * own, without zod, so client code that only needs the numbers stays small.
 */
export const uploadLimits = {
  pdfMaxBytes: 32 * 1024 * 1024,
  imageMaxBytes: 8 * 1024 * 1024,
  maxImagesPerResource: 30,
  pdfMimeTypes: ["application/pdf"],
  imageMimeTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;
