import type { Metadata } from "next";

import { SlidesEditor } from "@/components/project-docs/slides-editor";
import { pageUrls } from "@/components/site/page-meta";

export const metadata: Metadata = {
  title: "Project defense slides",
  description:
    "Turn your final project report into defense slides: the problem, objectives, methodology, diagrams, Gantt chart, results and conclusion, ready to edit and download as PowerPoint or PDF. No account, no AI.",
  // A report's deck editor (an app): /tools/slides is the page for search.
  robots: { index: false, follow: true },
  ...pageUrls("/tools/project-docs/slides"),
};

/** The slides take the whole window, as the writer does (see app/(workspace)/layout.tsx). */
export default function ProjectSlidesPage() {
  return <SlidesEditor />;
}
