import type { Metadata } from "next";

import { MergeImagesTool } from "@/components/file-tools/merge-images";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("merge-images");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function MergeImagesPage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your images",
          text: "Pick 2 to 20 from your gallery or computer. Drag them by their grip (⋮⋮) into order.",
        },
        {
          title: "Pick how to join them",
          text: "Side by side, one under another, or a grid. Or choose the ID card option to put the front and back on one A4 page.",
        },
        { title: "Download or share", text: "Save the result as a JPG, a PNG or a PDF, and check the preview first." },
      ]}
      faq={[
        [
          "How do I put an ID card's front and back on one page?",
          "Add exactly two images, the front first, then pick ID card front and back on A4. You get one A4 PDF with the front over the back, ready to print or upload.",
        ],
        [
          "Can I change the order?",
          "Yes. Drag a row by its grip (⋮⋮), or focus the grip and use the arrow keys. The first one in the list comes first, on the left or at the top.",
        ],
        [
          "Why is Transparent missing?",
          "Only PNG can be see-through. For JPG and PDF the background is white or black.",
        ],
        [
          "The joined image is very big. What now?",
          "Many photos side by side make a large picture. Send the result to Compress image or Compress PDF to make the file smaller.",
        ],
        ...sharedFaq,
      ]}
    >
      <MergeImagesTool />
    </ToolPage>
  );
}
