import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";

export const alt = "Hernehoraa's project proposal and report writer";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The writer page's screenshot, or its card: what it writes, and the formats it follows. */
export default function Image() {
  return screenshotOr("/proposal-report", () =>
    shareImage({
      eyebrow: "Proposal & report writer",
      title: "Your project proposal and report, in your university's format",
      highlight: "Word and PDF",
      context: "The cover, approval letters, contents, headings, captions and diagrams are done for you.",
      facts: ["Proposal", "Final report", "Internship report"],
    }),
  );
}
