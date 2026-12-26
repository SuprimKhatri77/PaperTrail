import type { Metadata } from "next";

import { CompressImageTool } from "@/components/file-tools/compress-image";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("compress-image");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function CompressImagePage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your photos",
          text: "Pick them from your gallery or computer, drop them here, or paste a screenshot.",
        },
        {
          title: "Say how small",
          text: "Pick a size such as 200 KB, or the form you're filling in: its size and pixels are set for you.",
        },
        {
          title: "Download or share",
          text: "Each photo comes out as close to the limit as it can, so it stays as sharp as the limit allows.",
        },
      ]}
      faq={[
        [
          "How does it hit an exact size?",
          "It tries the photo at different qualities and keeps the sharpest one under your limit. Only if even the lowest sensible quality is too big does it make the photo smaller in pixels too.",
        ],
        [
          "Where do the form presets come from?",
          "From each form's own official page or guide, linked under the preset. Forms change their rules, so check the latest notice too.",
        ],
        [
          "Why can't I open my iPhone photo?",
          "iPhones save photos as HEIC, which most browsers can't open. Share the photo to Files as JPEG first, or set Settings › Camera › Formats to Most Compatible.",
        ],
        ...sharedFaq,
      ]}
    >
      <CompressImageTool />
    </ToolPage>
  );
}
