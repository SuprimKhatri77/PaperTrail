import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";

export const alt = "Hernehoraa's presentation slides";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The slides page's screenshot, or its card: what a deck can hold, and how it's shown. */
export default function Image() {
  return screenshotOr("/slides", () =>
    shareImage({
      eyebrow: "Presentation slides",
      title: "Slides for your class, ready to present",
      highlight: "PowerPoint and PDF",
      context: "Eight looks, speaker notes, and a full-screen show with soft transitions. Free, no account.",
      facts: ["Class presentations", "Project defense", "Free"],
    }),
  );
}
