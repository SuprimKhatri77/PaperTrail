/*
 * Small pure helpers the file tools share: output names, image types, page ranges and box math. No DOM here, so
 * they are unit-tested (files.test.ts).
 */

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export const imageTypes: { value: ImageType; label: string; ext: string }[] = [
  { value: "image/jpeg", label: "JPG", ext: "jpg" },
  { value: "image/png", label: "PNG", ext: "png" },
  { value: "image/webp", label: "WebP", ext: "webp" },
];

/** What the tools read: the image types every browser decodes, and PDF. HEIC needs a decoder we don't ship. */
export const imageAccept = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const pdfAccept = "application/pdf,.pdf";

export function extFor(type: ImageType) {
  return imageTypes.find((item) => item.value === type)?.ext ?? "jpg";
}

export function labelFor(type: string) {
  return imageTypes.find((item) => item.value === type)?.label ?? (type === "application/pdf" ? "PDF" : "file");
}

/** The type a file really is, by its MIME type or, when the browser gave none, its extension. */
export function fileKind(file: { name: string; type: string }): ImageType | "application/pdf" | "heic" | null {
  const type = file.type.toLowerCase();
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (type === "application/pdf" || ext === "pdf") return "application/pdf";
  if (type === "image/jpeg" || type === "image/jpg" || ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (type === "image/png" || ext === "png") return "image/png";
  if (type === "image/webp" || ext === "webp") return "image/webp";
  if (type === "image/heic" || type === "image/heif" || ext === "heic" || ext === "heif") return "heic";
  return null;
}

/** "photo.jpg" → "photo-compressed.webp": the original's name, a word for what was done, and the new extension. */
export function outputName(original: string, suffix: string, ext: string) {
  const dot = original.lastIndexOf(".");
  const stem = (dot > 0 ? original.slice(0, dot) : original).trim() || "file";
  return `${stem}${suffix ? `-${suffix}` : ""}.${ext}`;
}

/** The same name twice in one zip would overwrite: "a.jpg", "a.jpg" → "a.jpg", "a (2).jpg". */
export function uniqueNames(names: string[]) {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return name;
    const dot = name.lastIndexOf(".");
    return dot > 0 ? `${name.slice(0, dot)} (${count})${name.slice(dot)}` : `${name} (${count})`;
  });
}

/** "1.2 MB", "240 KB", "512 B": in 1024s, like the operating system's file sizes. */
export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "−62%" from 1 MB to 380 KB; "+5%" when it grew. */
export function savedPercent(before: number, after: number) {
  if (before <= 0) return "";
  const change = Math.round(((after - before) / before) * 100);
  return change <= 0 ? `−${Math.abs(change)}%` : `+${change}%`;
}

/**
 * Pages to keep from "1-3, 5, 8-" (1-based, in the order written, out-of-range pages dropped). An empty string
 * keeps every page. Null when it can't be read, so the form can say so.
 */
export function parsePageRanges(input: string, pageCount: number): number[] | null {
  const text = input.trim();
  if (!text) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages: number[] = [];
  for (const raw of text.split(/[,;]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const match = /^(\d*)\s*[-–]\s*(\d*)$/.exec(part);
    if (match) {
      const from = match[1] ? Number(match[1]) : 1;
      const to = match[2] ? Number(match[2]) : pageCount;
      if (!match[1] && !match[2]) return null;
      const step = from <= to ? 1 : -1;
      for (let page = from; step > 0 ? page <= to : page >= to; page += step) {
        if (page >= 1 && page <= pageCount) pages.push(page);
      }
      continue;
    }
    if (!/^\d+$/.test(part)) return null;
    const page = Number(part);
    if (page >= 1 && page <= pageCount) pages.push(page);
  }
  return pages;
}

export type Size = { width: number; height: number };

/** The largest size that fits inside `box` and keeps `size`'s shape. Never scales up unless asked. */
export function fitInside(size: Size, box: Size, { enlarge = false } = {}): Size {
  const scale = Math.min(box.width / size.width, box.height / size.height, enlarge ? Infinity : 1);
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/** Scale so the longer side is at most `max` pixels (no change when it already is). */
export function limitLongSide(size: Size, max: number | null): Size {
  if (!max) return size;
  return fitInside(size, { width: max, height: max });
}

/** A width and height from one side and the other kept in proportion. */
export function keepRatio(size: Size, change: { width?: number; height?: number }): Size {
  if (change.width)
    return { width: change.width, height: Math.max(1, Math.round((size.height * change.width) / size.width)) };
  if (change.height)
    return { width: Math.max(1, Math.round((size.width * change.height) / size.height)), height: change.height };
  return size;
}

/** Millimetres at a print resolution, in pixels: 35 mm at 300 dpi → 413 px. */
export function mmToPx(mm: number, dpi: number) {
  return Math.round((mm / 25.4) * dpi);
}

/** PDF points (1/72 inch) for millimetres: A4 is 595 × 842 pt. */
export function mmToPt(mm: number) {
  return (mm / 25.4) * 72;
}

export const pageSizes = {
  a4: { label: "A4", width: mmToPt(210), height: mmToPt(297) },
  letter: { label: "Letter", width: 612, height: 792 },
} as const;
