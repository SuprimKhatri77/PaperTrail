import type { Metadata } from "next";

import { SlidesEditor } from "@/components/project-docs/slides-editor";

export const metadata: Metadata = {
  title: "Project defense slides",
  description:
    "Turn your final project report into defense slides: the problem, objectives, methodology, diagrams, Gantt chart, results and conclusion, ready to edit and download as PowerPoint or PDF. No account, no AI.",
};

/** The slides take the whole window, as the writer does (see app/(workspace)/layout.tsx). */
export default function ProjectSlidesPage() {
  return <SlidesEditor />;
}
