import type { Metadata } from "next";
import { Tinos } from "next/font/google";

import { ProjectDocsEditor } from "@/components/project-docs/editor";

// Metric-compatible with Times New Roman: devices without it (Android, Linux)
// still lay out the pages as they'll print.
const tinos = Tinos({
  variable: "--font-tinos",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Project proposal and report writer",
  description:
    "Write your BCA project proposal or final report and download it in Pokhara University's format: A4, Times New Roman, 1.5\" binding margin, numbered headings, captions, contents page and, for the report, the declaration and approval pages. As a PDF or a Word file.",
};

/** The writer takes the whole window (see app/(workspace)/layout.tsx). */
export default function ProjectDocsPage() {
  return <ProjectDocsEditor fontClassName={tinos.variable} />;
}
