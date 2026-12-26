import type { Metadata } from "next";

import { CompressPdfTool } from "@/components/file-tools/compress-pdf";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("compress-pdf");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function CompressPdfPage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        {
          title: "Add your PDF",
          text: "Choose a scanned assignment, certificate or form from your phone or computer.",
        },
        { title: "Pick how small", text: "Balanced is clear on any screen. Choose Strong if the limit is tight." },
        {
          title: "Download or share",
          text: "You see the size before and after. If the copy is not smaller, we say so and keep your original.",
        },
      ]}
      faq={[
        [
          "Why can't I select text in the compressed PDF?",
          "Every page is saved as a picture, which is how it gets small. Scans and photos of pages are pictures already, so nothing is lost. Keep your original if you need to copy text from it.",
        ],
        [
          "It says the PDF is already as small as it can be.",
          "Some PDFs, such as plain typed text, are tiny already, and turning them into pictures would make them bigger. Try Strong, or keep the original.",
        ],
        [
          "Which strength should I use?",
          "Start with Balanced. If an upload still says the file is too big, run it again with Strong. Use Light only if it will be printed.",
        ],
        ...sharedFaq,
      ]}
    >
      <CompressPdfTool />
    </ToolPage>
  );
}
