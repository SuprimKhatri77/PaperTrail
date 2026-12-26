import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage, shareImageSize, shareImageType } from "@/components/site/share-image";
import { fileTools, fileToolsHref } from "@/lib/file-tools/catalog";

export const alt = "Hernehoraa's free file tools";
export const size = shareImageSize;
export const contentType = shareImageType;

/** The tools page's screenshot, or its card: what the tools do, and that nothing is uploaded. */
export default function Image() {
  return screenshotOr(fileToolsHref, () =>
    shareImage({
      eyebrow: "Free file tools",
      title: "Shrink, crop and merge files, without uploading them",
      highlight: "Nothing uploaded",
      context: "Compress a photo under 200 KB for a form, turn photos into one PDF, merge PDFs. In your browser.",
      facts: [`${fileTools.length} tools`, "Free", "No sign-up"],
    }),
  );
}
