import type { Metadata } from "next";

import { ImageToPdfTool } from "@/components/file-tools/image-to-pdf";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("image-to-pdf");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function ImageToPdfPage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your photos",
          text: "Pick the photos of your pages from your gallery or computer, or drop them here.",
        },
        {
          title: "Put them in order",
          text: "Drag a photo by its grip (⋮⋮) to move it. Page 1 is the top of the list.",
        },
        {
          title: "Make the PDF",
          text: "Choose A4 for assignments, then download it or share it straight from your phone.",
        },
      ]}
      faq={[
        [
          "Which page size should I pick?",
          "A4 for most offices and colleges in Nepal. Pick Letter if a form asks for it, or Same as photo to keep each photo whole with no white around it.",
        ],
        [
          "Can I mix portrait and landscape photos?",
          "Yes. With Auto, each page turns to suit its photo, so a wide photo is not squeezed into a tall page.",
        ],
        [
          "The PDF is too big to upload. What now?",
          "Use Compress PDF next. It makes the file much smaller, and it is one tap away once your PDF is ready.",
        ],
        ...sharedFaq,
      ]}
    >
      <ImageToPdfTool />
    </ToolPage>
  );
}
