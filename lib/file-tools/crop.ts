import type { Size } from "./files";
import type { Rect } from "./layout";

/*
 * The crop box's arithmetic, in the (turned) picture's own pixels: fitting a shape, moving, resizing from a handle
 * with or without a fixed shape, and mapping the box back to the original photo's pixels once it has been turned.
 * Pure, so it is unit-tested (crop.test.ts); components/file-tools/crop-image.tsx draws it.
 */

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Smallest box, in picture pixels: smaller can't be grabbed or seen. */
export const MIN_CROP = 16;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** The largest box of `ratio` (width ÷ height) inside `bounds`, centred; the whole picture when ratio is null. */
export function fitAspect(bounds: Size, ratio: number | null, fill = 1): Rect {
  if (!ratio) {
    const width = bounds.width * fill;
    const height = bounds.height * fill;
    return { x: (bounds.width - width) / 2, y: (bounds.height - height) / 2, width, height };
  }
  let width = bounds.width * fill;
  let height = width / ratio;
  if (height > bounds.height * fill) {
    height = bounds.height * fill;
    width = height * ratio;
  }
  return { x: (bounds.width - width) / 2, y: (bounds.height - height) / 2, width, height };
}

/** The box moved by (dx, dy), kept inside the picture. */
export function moveCrop(start: Rect, dx: number, dy: number, bounds: Size): Rect {
  return {
    ...start,
    x: clamp(start.x + dx, 0, bounds.width - start.width),
    y: clamp(start.y + dy, 0, bounds.height - start.height),
  };
}

/**
 * The box resized by dragging `handle` by (dx, dy). The opposite corner or edge stays put. With a ratio, the box
 * keeps its shape: a corner follows whichever way the pointer moved more, an edge grows the other side about the
 * middle. Never smaller than MIN_CROP, never outside the picture.
 */
export function resizeCrop(
  start: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  bounds: Size,
  ratio: number | null,
): Rect {
  const left = start.x;
  const top = start.y;
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");

  if (!ratio) {
    let x1 = left;
    let y1 = top;
    let x2 = right;
    let y2 = bottom;
    if (west) x1 = clamp(left + dx, 0, right - MIN_CROP);
    if (east) x2 = clamp(right + dx, left + MIN_CROP, bounds.width);
    if (north) y1 = clamp(top + dy, 0, bottom - MIN_CROP);
    if (south) y2 = clamp(bottom + dy, top + MIN_CROP, bounds.height);
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
  }

  const minWidth = Math.max(MIN_CROP, MIN_CROP * ratio);
  if ((west || east) && (north || south)) {
    // A corner: the anchor is the opposite corner; the width follows the bigger move, the height its shape.
    const anchorX = west ? right : left;
    const anchorY = north ? bottom : top;
    const wantWidth = start.width + (west ? -dx : dx);
    const wantHeight = start.height + (north ? -dy : dy);
    let width =
      Math.abs(wantWidth - start.width) >= Math.abs(wantHeight - start.height) * ratio ? wantWidth : wantHeight * ratio;
    const roomX = west ? anchorX : bounds.width - anchorX;
    const roomY = north ? anchorY : bounds.height - anchorY;
    width = clamp(width, minWidth, Math.min(roomX, roomY * ratio));
    const height = width / ratio;
    return { x: west ? anchorX - width : anchorX, y: north ? anchorY - height : anchorY, width, height };
  }

  if (west || east) {
    // A side edge: the width changes from the far edge; the height follows about the box's middle.
    const anchorX = west ? right : left;
    const middleY = top + start.height / 2;
    const roomX = west ? anchorX : bounds.width - anchorX;
    const roomY = Math.min(middleY, bounds.height - middleY) * 2;
    const width = clamp(start.width + (west ? -dx : dx), minWidth, Math.min(roomX, roomY * ratio));
    const height = width / ratio;
    return { x: west ? anchorX - width : anchorX, y: middleY - height / 2, width, height };
  }

  // A top or bottom edge.
  const anchorY = north ? bottom : top;
  const middleX = left + start.width / 2;
  const roomY = north ? anchorY : bounds.height - anchorY;
  const roomX = Math.min(middleX, bounds.width - middleX) * 2;
  const height = clamp(start.height + (north ? -dy : dy), minWidth / ratio, Math.min(roomY, roomX / ratio));
  const width = height * ratio;
  return { x: middleX - width / 2, y: north ? anchorY - height : anchorY, width, height };
}

export type Turn = 0 | 90 | 180 | 270;

/** The picture's size after `turn` clockwise. */
export function turnedSize(size: Size, turn: Turn): Size {
  return turn === 90 || turn === 270 ? { width: size.height, height: size.width } : size;
}

/**
 * A box drawn on the turned picture, in the original's pixels (where the drawing code crops before turning).
 * `size` is the original's upright size.
 */
export function toSourceRect(rect: Rect, turn: Turn, size: Size): Rect {
  const { width: W, height: H } = size;
  const corner = (u: number, v: number) => {
    switch (turn) {
      case 90:
        return { x: v, y: H - u };
      case 180:
        return { x: W - u, y: H - v };
      case 270:
        return { x: W - v, y: u };
      default:
        return { x: u, y: v };
    }
  };
  const a = corner(rect.x, rect.y);
  const b = corner(rect.x + rect.width, rect.y + rect.height);
  const x = Math.round(Math.min(a.x, b.x));
  const y = Math.round(Math.min(a.y, b.y));
  return {
    x,
    y,
    width: Math.max(1, Math.min(W - x, Math.round(Math.abs(a.x - b.x)))),
    height: Math.max(1, Math.min(H - y, Math.round(Math.abs(a.y - b.y)))),
  };
}
