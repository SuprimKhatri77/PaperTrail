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
    "Write your project proposal or final report in your university's format and download it as a PDF or a Word file: Pokhara University's BCA and BCSIT, Tribhuvan University's BCA and BSc CSIT, and Pokhara University's BCA internship report with its weekly log. A4, Times New Roman, the binding margin, numbered headings and captions, the contents page and, for the report, the approval pages.",
};

/** The writer takes the whole window (see app/(workspace)/layout.tsx). */
export default function ProjectDocsPage() {
  return <ProjectDocsEditor fontClassName={tinos.variable} />;
}
