import type { Metadata } from "next";

import { ResizeImageTool } from "@/components/file-tools/resize-image";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("resize-image");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function ResizeImagePage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your photos",
          text: "Pick them from your gallery or computer, drop them here, or paste a screenshot.",
        },
        {
          title: "Say what size",
          text: "Type a width and height in pixels, pick a percent, or set the longest side. Keep proportions on so nothing looks stretched.",
        },
        {
          title: "Download or share",
          text: "Each photo keeps its type and gets a name ending in -resized. Many at once come as one zip.",
        },
      ]}
      faq={[
        [
          "What does keep proportions do?",
          "It changes the other side for you so the picture isn't squashed or stretched. With many photos, each one keeps its own shape and fits inside the width and height you typed.",
        ],
        [
          "Is it OK to make a photo bigger?",
          "You can, but it won't get sharper. The computer only spreads the same detail over more pixels, so a small photo looks soft when enlarged.",
        ],
        [
          "How is this different from compress?",
          "Resize changes the pixels, the width and height. Compress changes the file size in KB or MB. Smaller pixels usually mean a smaller file too, but if a form asks for KB, use Compress image.",
        ],
        [
          "Why is there a warning about 8000 pixels?",
          "Pictures that big can use too much memory, and some phones fail to make them. Pick a smaller size if it doesn't work.",
        ],
        ...sharedFaq,
      ]}
    >
      <ResizeImageTool />
    </ToolPage>
  );
}
