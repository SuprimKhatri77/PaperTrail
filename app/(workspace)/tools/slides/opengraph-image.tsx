import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";

export const alt = "Hernehoraa's presentation slides";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The Slides tool's screenshot, or its card. */
export default function Image() {
  return screenshotOr("/tools/slides", () =>
    shareImage({
      eyebrow: "Presentation slides",
      title: "Slides for any class presentation",
      highlight: "PowerPoint and PDF",
      context: "Present full screen or download it. No account; it saves in your browser.",
      facts: ["Title slide", "Points and columns", "Quotes and big numbers"],
    }),
  );
}
