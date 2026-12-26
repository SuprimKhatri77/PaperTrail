import type { Metadata } from "next";

import { MergePdfTool } from "@/components/file-tools/merge-pdf";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("merge-pdf");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function MergePdfPage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        { title: "Add your PDFs", text: "Choose two or more PDFs from your phone or computer, or drop them here." },
        {
          title: "Order them",
          text: "Drag a file by its grip (⋮⋮) to reorder. To keep only some pages, write them under it, like 1-3, 5.",
        },
        { title: "Merge and download", text: "You get one PDF, named merged.pdf. Share it or save it." },
      ]}
      faq={[
        [
          "How do I keep only some pages?",
          "Write them under the file, such as 1-3, 5. Leave it empty to keep every page. Pages are joined in the order you write them.",
        ],
        [
          "Why was my PDF not added?",
          "A PDF with a password can't be opened here. Open it in your PDF app, save a copy without the password, then add that copy.",
        ],
        [
          "Is there a limit?",
          "Up to 30 PDFs at once. Very large files can be slow on an old phone, because everything happens on your device.",
        ],
        ...sharedFaq,
      ]}
    >
      <MergePdfTool />
    </ToolPage>
  );
}
