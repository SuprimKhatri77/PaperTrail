import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImageSize, shareImageType, siteCard } from "@/components/site/share-image";
import { classesHref } from "@/lib/catalog/paths";

export const alt = "The school classes on Hernehoraa, with their question papers and notes";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The school classes page's screenshot, or the site-wide card. */
export default function Image() {
  return screenshotOr(classesHref, siteCard);
}
