import type { Metadata } from "next";

import { CropImageTool } from "@/components/file-tools/crop-image";
import { sharedFaq, ToolPage } from "@/components/file-tools/tool-page";
import { pageUrls } from "@/components/site/page-meta";
import { fileTool, fileToolHref } from "@/lib/file-tools/catalog";

const tool = fileTool("crop-image");

export const metadata: Metadata = {
  title: tool.title,
  description: tool.description,
  ...pageUrls(fileToolHref(tool.slug), { ownCard: true }),
};

export default function CropImagePage() {
  return (
    <ToolPage
      slug={tool.slug}
      steps={[
        { title: "Open a photo", text: "Pick it from your gallery or computer, drop it here, or paste a screenshot." },
        {
          title: "Frame it",
          text: "Drag the box and its corners, or pick a shape: square, passport-style or the IOE entrance photo. Turn it upright if it's sideways.",
        },
        { title: "Save it", text: "Download it, share it, or carry it straight into the compressor for a form." },
      ]}
      faq={[
        [
          "Does cropping lower the quality?",
          "No more than saving a photo does: the crop is cut from your original photo's full pixels, not from the smaller preview you see.",
        ],
        [
          "How do I make a passport-size photo?",
          "Pick the 35 × 45 mm shape and frame your face with some room above the head. Then compress it if the form has a size limit.",
        ],
        ...sharedFaq,
      ]}
    >
      <CropImageTool />
    </ToolPage>
  );
}
