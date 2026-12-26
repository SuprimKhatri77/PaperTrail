import { shareImageSize, shareImageType } from "@/components/site/share-image";
import { toolShareAlt, toolShareImage } from "@/components/file-tools/tool-share-image";

export const alt = toolShareAlt("compress-image");
export const size = shareImageSize;
export const contentType = shareImageType;

export default function Image() {
  return toolShareImage("compress-image");
}
