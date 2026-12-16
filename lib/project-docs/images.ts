/*
 * Images a document uses (the cover logo, figures). They are stored apart from
 * the document text (storage.ts) and handed to the renderers by id. Only PNG
 * and JPEG are kept, the two formats both a browser and Word show; anything
 * else is converted to PNG when it's added.
 */

export type ImageType = "png" | "jpg";

export type StoredImage = {
  id: string;
  type: ImageType;
  /** Natural size in pixels. */
  width: number;
  height: number;
  data: Uint8Array;
};

export type ImageMap = ReadonlyMap<string, StoredImage>;

export function mimeOf(type: ImageType) {
  return type === "png" ? "image/png" : "image/jpeg";
}

/** Width of the text column on A4 with 1.5" + 1" side margins: 5.77 in. */
export const textWidthInches = 8.27 - 1.5 - 1;

/**
 * Printed size of a figure in CSS pixels (96 per inch): `percent` of the text
 * width, never taller than `maxHeightInches`, aspect ratio kept.
 */
export function figureSize(image: Pick<StoredImage, "width" | "height">, percent: number, maxHeightInches = 7.5) {
  let width = (textWidthInches * 96 * percent) / 100;
  let height = (width * image.height) / Math.max(image.width, 1);
  const maxHeight = maxHeightInches * 96;
  if (height > maxHeight) {
    width = (width * maxHeight) / height;
    height = maxHeight;
  }
  return { width: Math.round(width), height: Math.round(height) };
}

/** The smallest and largest share of the text width a figure can take. */
export const minFigurePercent = 20;
export const maxFigurePercent = 100;

/**
 * The share of the text width after dragging a figure from `startWidth` to
 * `nextWidth` pixels (both as drawn). Scales the percent it started at, so a
 * figure held back by the height cap doesn't jump when the drag begins.
 */
export function resizedPercent(startPercent: number, startWidth: number, nextWidth: number) {
  if (startWidth <= 0) return startPercent;
  const percent = Math.round((startPercent * nextWidth) / startWidth);
  return Math.min(maxFigurePercent, Math.max(minFigurePercent, percent));
}
