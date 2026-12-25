import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImageSize, shareImageType, siteCard } from "@/components/site/share-image";

export const alt = "Hernehoraa's pricing: what's free, and the codes that unlock the writer's downloads";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The pricing page's screenshot, or the site-wide card. */
export default function Image() {
  return screenshotOr("/pricing", siteCard);
}
