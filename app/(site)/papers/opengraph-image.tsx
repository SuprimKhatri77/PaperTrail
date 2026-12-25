import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImageSize, shareImageType, siteCard } from "@/components/site/share-image";
import { papersHref } from "@/lib/catalog/explore";

export const alt = "Every question paper, note and syllabus on Hernehoraa, in one table";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The papers table's screenshot, or the site-wide card. */
export default function Image() {
  return screenshotOr(papersHref, siteCard);
}
