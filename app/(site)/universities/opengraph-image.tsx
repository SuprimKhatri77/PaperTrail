import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImageSize, shareImageType, siteCard } from "@/components/site/share-image";
import { universitiesHref } from "@/lib/catalog/paths";

export const alt = "The universities on Hernehoraa, with their programs, question papers and notes";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The universities page's screenshot, or the site-wide card. */
export default function Image() {
  return screenshotOr(universitiesHref, siteCard);
}
