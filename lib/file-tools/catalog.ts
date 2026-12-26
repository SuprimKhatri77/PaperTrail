/*
 * The free file tools: one page each under /tools/<slug>, all listed on /tools. Everything runs in the visitor's
 * browser; nothing is uploaded or kept. This list feeds the showcase, each tool page's heading and "other tools"
 * strip, the sitemap and the menus. Icons live with the components (components/file-tools/tool-icon.tsx) so this
 * file stays plain data.
 */

export type FileToolSlug =
  | "compress-image"
  | "resize-image"
  | "crop-image"
  | "convert-image"
  | "image-to-pdf"
  | "merge-pdf"
  | "merge-images"
  | "compress-pdf";

export type FileTool = {
  slug: FileToolSlug;
  /** Short name for menus and cards: "Compress image". */
  name: string;
  /** The page's h1 and title. */
  title: string;
  /** One line under the name on cards. */
  summary: string;
  /** The page's meta description. */
  description: string;
  /** What goes in and what comes out, in mono on cards: "JPG · PNG · WebP → smaller". */
  io: string;
  group: "image" | "pdf";
};

export const fileTools: FileTool[] = [
  {
    slug: "compress-image",
    name: "Compress image",
    title: "Compress an image to the size a form asks for",
    summary: "Shrink photos to a target size, such as under 200 KB, for forms and email.",
    description:
      "Compress JPG, PNG and WebP photos to an exact size, such as under 100 KB or 1 MB, for online forms. Free, in your browser; your photos are never uploaded.",
    io: "JPG · PNG · WebP → smaller",
    group: "image",
  },
  {
    slug: "resize-image",
    name: "Resize image",
    title: "Resize an image to exact pixels",
    summary: "Set the width and height in pixels or by percent, many photos at once.",
    description:
      "Resize JPG, PNG and WebP images to exact pixels or by percent, one or many at once. Free, in your browser; your images are never uploaded.",
    io: "Any size → the size you need",
    group: "image",
  },
  {
    slug: "crop-image",
    name: "Crop image",
    title: "Crop and rotate an image",
    summary: "Cut a photo to a square, passport shape or any frame, and turn it upright.",
    description:
      "Crop a photo freely or to a fixed shape (square, 4:3, passport), and rotate it. Free, in your browser; your photos are never uploaded.",
    io: "Photo → the part you want",
    group: "image",
  },
  {
    slug: "convert-image",
    name: "Convert image",
    title: "Convert images between JPG, PNG and WebP",
    summary: "Turn PNG into JPG, JPG into PNG, or either into WebP.",
    description:
      "Convert images between JPG, PNG and WebP, one or many at once. Free, in your browser; your images are never uploaded.",
    io: "JPG ↔ PNG ↔ WebP",
    group: "image",
  },
  {
    slug: "merge-images",
    name: "Merge images",
    title: "Join images side by side or one under another",
    summary: "Put photos in a row, a column or a grid, or a card's front and back on one page.",
    description:
      "Join images side by side, one under another or in a grid, or put an ID card's front and back on one A4 page. Free, in your browser; nothing is uploaded.",
    io: "Images → one image or PDF",
    group: "image",
  },
  {
    slug: "image-to-pdf",
    name: "Images to PDF",
    title: "Turn photos into one PDF",
    summary: "Make one PDF from photos of pages, in the order you choose, on A4 or at the photo's size.",
    description:
      "Turn JPG, PNG and WebP photos into one PDF, in the order you choose, on A4, Letter or at each photo's size. Free, in your browser; nothing is uploaded.",
    io: "Photos → PDF",
    group: "pdf",
  },
  {
    slug: "merge-pdf",
    name: "Merge PDFs",
    title: "Merge PDF files into one",
    summary: "Join PDFs in the order you choose, and keep only the pages you need.",
    description:
      "Merge PDF files into one, in the order you choose, keeping only the pages you need. Free, in your browser; your files are never uploaded.",
    io: "PDFs → one PDF",
    group: "pdf",
  },
  {
    slug: "compress-pdf",
    name: "Compress PDF",
    title: "Compress a PDF to a smaller file",
    summary: "Make a scanned PDF small enough to upload or email.",
    description:
      "Compress a PDF, such as a scanned assignment or certificate, to a smaller file for uploading or email. Free, in your browser; your file is never uploaded.",
    io: "PDF → smaller PDF",
    group: "pdf",
  },
];

export const fileToolsHref = "/tools";

export function fileToolHref(slug: FileToolSlug) {
  return `/tools/${slug}`;
}

export function fileTool(slug: FileToolSlug): FileTool {
  const tool = fileTools.find((item) => item.slug === slug);
  if (!tool) throw new Error(`Unknown file tool: ${slug}`);
  return tool;
}
