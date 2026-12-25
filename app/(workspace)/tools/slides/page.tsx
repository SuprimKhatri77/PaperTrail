import type { Metadata } from "next";

import { PresentationEditor } from "@/components/project-docs/presentation-editor";
import { pageUrls } from "@/components/site/page-meta";

export const metadata: Metadata = {
  title: "Presentation slides",
  description:
    "Make slides for any class presentation: a title slide with who presents and to whom, points, two columns, a big number, a quote and section breaks. Present full screen, or download as PowerPoint or PDF. No account, and it saves in your browser.",
  ...pageUrls("/tools/slides", { ownCard: true }),
};

/** The slides take the whole window, as the writer does (see app/(workspace)/layout.tsx). */
export default function SlidesPage() {
  return <PresentationEditor />;
}
