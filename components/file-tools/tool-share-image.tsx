import { screenshotOr } from "@/components/site/share-screenshot";
import { shareImage } from "@/components/site/share-image";
import { fileTool, fileToolHref, type FileToolSlug } from "@/lib/file-tools/catalog";

/** A tool page's share image: its screenshot, or a card from its catalog entry (name, what goes in and out). */
export function toolShareImage(slug: FileToolSlug) {
  const tool = fileTool(slug);
  return screenshotOr(fileToolHref(slug), () =>
    shareImage({
      eyebrow: "Free file tool",
      title: tool.title,
      highlight: tool.io,
      context: tool.summary,
      facts: ["Free", "No sign-up", "Nothing uploaded"],
    }),
  );
}

/** The alt text for a tool page's share image. */
export function toolShareAlt(slug: FileToolSlug) {
  return `${fileTool(slug).name}, a free tool on Hernehoraa`;
}
