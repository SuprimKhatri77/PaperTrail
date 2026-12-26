import {
  ArrowsInSimple,
  ArrowsOut,
  Crop,
  FilePdf,
  Files,
  ImagesSquare,
  Swap,
  FileArrowDown,
} from "@phosphor-icons/react/ssr";
import type { Icon } from "@phosphor-icons/react";

import type { FileToolSlug } from "@/lib/file-tools/catalog";

/** One icon per file tool, for cards, menus and page headings. */
export const toolIcons: Record<FileToolSlug, Icon> = {
  "compress-image": ArrowsInSimple,
  "resize-image": ArrowsOut,
  "crop-image": Crop,
  "convert-image": Swap,
  "merge-images": ImagesSquare,
  "image-to-pdf": FilePdf,
  "merge-pdf": Files,
  "compress-pdf": FileArrowDown,
};
