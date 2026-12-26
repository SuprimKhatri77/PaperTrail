"use client";

import { compressPdf, type PdfStrength } from "./pdf";

/**
 * A copy of the PDF under `limitBytes`, for forms with a size limit: tries Balanced, then Strong, and returns the
 * first that fits (with the strength used), or null when even Strong is too big.
 */
export async function shrinkPdfUnder(
  file: File,
  limitBytes: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ blob: Blob; strength: PdfStrength } | null> {
  for (const strength of ["balanced", "strong"] as const) {
    const blob = await compressPdf(file, strength, onProgress);
    if (blob.size <= limitBytes) return { blob, strength };
  }
  return null;
}
