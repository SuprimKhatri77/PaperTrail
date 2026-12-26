import { shareImageSize, shareImageType } from "@/components/site/share-image";
import { toolShareAlt, toolShareImage } from "@/components/file-tools/tool-share-image";

export const alt = toolShareAlt("image-to-pdf");
export const size = shareImageSize;
export const contentType = shareImageType;

export default function Image() {
  return toolShareImage("image-to-pdf");
}
