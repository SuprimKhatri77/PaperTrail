import type { Metadata } from "next";
import { Tinos } from "next/font/google";

import { ProjectDocsEditor } from "@/components/project-docs/editor";
import { PageTitle, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";

// Metric-compatible with Times New Roman: devices without it (Android, Linux)
// still lay out the pages as they'll print.
const tinos = Tinos({ variable: "--font-tinos", subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Project proposal writer",
  description:
    "Write your BCA project proposal and download it in Pokhara University's format: A4, Times New Roman, 1.5\" binding margin, numbered headings, captions and contents page. As a PDF or a Word file.",
};

export default function ProjectDocsPage() {
  return (
    <SitePage crumbs={[{ label: "Tools" }, { label: "Project proposal" }]}>
      <PageTitle
        title="Project proposal writer"
        description="Type or paste your text; the cover, numbering, contents page and formatting follow the university's project guidelines. Download it as a PDF or a Word file."
        meta={
          <>
            <Badge>Pokhara University · BCA</Badge>
            <Badge>PDF and Word</Badge>
            <Badge>No sign-up</Badge>
          </>
        }
      />
      <ProjectDocsEditor fontClassName={tinos.variable} />
    </SitePage>
  );
}
