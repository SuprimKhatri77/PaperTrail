import type { Metadata } from "next";

import { ConvertImageTool } from "@/components/file-tools/convert-image";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("convert-image");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function ConvertImagePage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your images",
          text: "Pick them from your gallery or computer, drop them here, or paste a screenshot.",
        },
        { title: "Pick the new type", text: "JPG, PNG or WebP. Most forms and portals want JPG." },
        {
          title: "Download or share",
          text: "Each image is saved under its own name with the new ending. Many at once come as one zip.",
        },
      ]}
      faq={[
        [
          "Which type should I pick?",
          "JPG for photos and for most forms. PNG for screenshots, logos and anything that must stay sharp or see-through. WebP is small, but some older apps and sites don't take it.",
        ],
        [
          "What happens to see-through parts when I save as JPG?",
          "JPG can't be see-through, so those parts are filled with white or black, whichever you pick.",
        ],
        [
          "Does converting make the picture worse?",
          "PNG keeps every pixel as it is. JPG and WebP squeeze the picture a little; at 90% you won't see the difference. Converting a JPG to PNG won't bring back detail the JPG already lost, and the file gets bigger.",
        ],
        ...sharedFaq,
      ]}
    >
      <ConvertImageTool />
    </ToolPage>
  );
}
