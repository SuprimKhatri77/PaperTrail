import { fitInside, limitLongSide, type Size } from "./files";

/*
 * Pure planning for the image tools: how hard to compress to reach a size, where each image goes when several are
 * joined, and where a photo sits on a PDF page. The drawing itself is in image-ops.ts and pdf.ts; this is the
 * arithmetic, kept here so it is unit-tested (layout.test.ts).
 */

export type Encoded = { bytes: number };

/** Lowest JPEG/WebP quality tried before making the picture smaller instead: below it artefacts show. */
export const MIN_QUALITY = 0.4;
export const MAX_QUALITY = 0.92;

/**
 * Find the best picture under `target` bytes: the highest quality that fits at full size (a binary search over
 * quality, seven tries), and only if even the lowest quality is too big, fewer pixels, then search again.
 * `encode` draws and encodes at a size and quality; PNG (lossless) only shrinks. Returns the best fit, or the
 * smallest one tried when nothing fits (the caller says so).
 */
export async function searchTarget<Result extends Encoded>({
  natural,
  maxSide,
  target,
  lossy,
  encode,
}: {
  natural: Size;
  maxSide: number | null;
  target: number;
  lossy: boolean;
  encode: (size: Size, quality: number) => Promise<Result>;
}): Promise<{ result: Result; size: Size; quality: number; fits: boolean }> {
  let size = limitLongSide(natural, maxSide);
  let smallest: { result: Result; size: Size; quality: number } | null = null;
  const keep = (result: Result, at: Size, quality: number) => {
    if (!smallest || result.bytes < smallest.result.bytes) smallest = { result, size: at, quality };
  };

  for (let round = 0; round < 8; round++) {
    if (lossy) {
      const top = await encode(size, MAX_QUALITY);
      keep(top, size, MAX_QUALITY);
      if (top.bytes <= target) return { result: top, size, quality: MAX_QUALITY, fits: true };

      const bottom = await encode(size, MIN_QUALITY);
      keep(bottom, size, MIN_QUALITY);
      if (bottom.bytes <= target) {
        let low = MIN_QUALITY;
        let high = MAX_QUALITY;
        let fit = { result: bottom, quality: MIN_QUALITY };
        for (let step = 0; step < 6; step++) {
          const quality = (low + high) / 2;
          const tried = await encode(size, quality);
          if (tried.bytes <= target) {
            fit = { result: tried, quality };
            low = quality;
          } else high = quality;
        }
        return { result: fit.result, size, quality: fit.quality, fits: true };
      }
      size = shrinkToward(size, bottom.bytes, target);
    } else {
      const tried = await encode(size, 1);
      keep(tried, size, 1);
      if (tried.bytes <= target) return { result: tried, size, quality: 1, fits: true };
      size = shrinkToward(size, tried.bytes, target);
    }
    if (size.width <= 16 || size.height <= 16) break;
  }
  const best = smallest as { result: Result; size: Size; quality: number } | null;
  if (!best) throw new Error("Nothing was encoded");
  return { ...best, fits: false };
}

/** Bytes grow roughly with the pixel count: scale both sides by √(target ÷ bytes), a little under to land below. */
function shrinkToward(size: Size, bytes: number, target: number): Size {
  const ratio = Math.min(0.9, Math.max(0.35, Math.sqrt(target / bytes) * 0.95));
  return { width: Math.max(16, Math.round(size.width * ratio)), height: Math.max(16, Math.round(size.height * ratio)) };
}

export type Rect = { x: number; y: number; width: number; height: number };

export type MergeLayout = "row" | "column" | "grid";

/**
 * Where each image goes when joined: in a row they share a height, in a column a width, in a grid each sits
 * centred in an equal cell (two columns, or three from seven images). `gap` is in output pixels, also around the
 * edge. The whole is capped at `maxSide` on its longer side so a row of phone photos stays a sensible file.
 */
export function planMerge(sizes: Size[], layout: MergeLayout, gap: number, maxSide = 6000) {
  if (sizes.length === 0) return { width: 1, height: 1, rects: [] as Rect[] };
  let rects: Rect[];
  let width: number;
  let height: number;

  if (layout === "row") {
    const h = Math.min(...sizes.map((size) => size.height));
    let x = gap;
    rects = sizes.map((size) => {
      const w = (size.width * h) / size.height;
      const rect = { x, y: gap, width: w, height: h };
      x += w + gap;
      return rect;
    });
    width = x;
    height = h + gap * 2;
  } else if (layout === "column") {
    const w = Math.min(...sizes.map((size) => size.width));
    let y = gap;
    rects = sizes.map((size) => {
      const h = (size.height * w) / size.width;
      const rect = { x: gap, y, width: w, height: h };
      y += h + gap;
      return rect;
    });
    width = w + gap * 2;
    height = y;
  } else {
    const columns = sizes.length <= 4 ? Math.min(2, sizes.length) : sizes.length <= 6 ? 2 : 3;
    const rows = Math.ceil(sizes.length / columns);
    // Cells as big as the smallest image's longer side, so nothing is blown up much.
    const cell = Math.min(...sizes.map((size) => Math.max(size.width, size.height)));
    rects = sizes.map((size, index) => {
      const fit = fitInside(size, { width: cell, height: cell }, { enlarge: true });
      const column = index % columns;
      const row = Math.floor(index / columns);
      return {
        x: gap + column * (cell + gap) + (cell - fit.width) / 2,
        y: gap + row * (cell + gap) + (cell - fit.height) / 2,
        width: fit.width,
        height: fit.height,
      };
    });
    width = gap + columns * (cell + gap);
    height = gap + rows * (cell + gap);
  }

  const scale = Math.min(1, maxSide / Math.max(width, height));
  const round = (value: number) => Math.round(value * scale);
  return {
    width: Math.max(1, round(width)),
    height: Math.max(1, round(height)),
    rects: rects.map((rect) => ({
      x: round(rect.x),
      y: round(rect.y),
      width: Math.max(1, round(rect.width)),
      height: Math.max(1, round(rect.height)),
    })),
  };
}

export type PageFit = "a4" | "letter" | "image";
export type Orientation = "auto" | "portrait" | "landscape";

/**
 * A photo on a PDF page, in points: the page (A4/Letter turned to match the photo when "auto", or the photo's own
 * size at 150 dpi for "image") and the photo's box, as large as fits inside the margins and centred.
 */
export function placeOnPage(
  image: Size,
  page: Size | null,
  orientation: Orientation,
  margin: number,
): { page: Size; box: Rect } {
  if (!page) {
    // At 150 dpi a phone photo of a page comes out near A4; points are 1/72 inch.
    const width = (image.width / 150) * 72;
    const height = (image.height / 150) * 72;
    return {
      page: { width: width + margin * 2, height: height + margin * 2 },
      box: { x: margin, y: margin, width, height },
    };
  }
  const landscape = orientation === "landscape" || (orientation === "auto" && image.width > image.height);
  const sheet = landscape
    ? { width: Math.max(page.width, page.height), height: Math.min(page.width, page.height) }
    : { width: Math.min(page.width, page.height), height: Math.max(page.width, page.height) };
  const room = { width: sheet.width - margin * 2, height: sheet.height - margin * 2 };
  const scale = Math.min(room.width / image.width, room.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    page: sheet,
    box: { x: (sheet.width - width) / 2, y: (sheet.height - height) / 2, width, height },
  };
}
