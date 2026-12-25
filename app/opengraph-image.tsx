import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImageSize, shareImageType, siteCard } from "@/components/site/share-image";
import { site } from "@/lib/site";

export const alt = `${site.name}: exam aayo? Herne hora. Past papers and notes for your course or class`;
export const size = shareImageSize;
export const contentType = shareImageType;

/** The home page's screenshot, or the site-wide card. */
export default function Image() {
  return screenshotOr("/", siteCard);
}
