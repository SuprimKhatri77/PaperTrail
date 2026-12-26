import type { Metadata } from "next";

import { MyDocuments } from "@/components/project-docs/my-documents";
import { PageTitle, SitePage } from "@/components/site/page";

// Each browser's own list (IndexedDB): nothing here for a search engine.
export const metadata: Metadata = {
  title: "My documents",
  description: "Your proposals, reports and slides, saved in this browser.",
  robots: { index: false, follow: true },
};

export default function DocumentsPage() {
  return (
    <SitePage crumbs={[{ label: "My documents" }]}>
      <PageTitle
        title="My documents"
        description="Your proposals, reports and slides, saved in this browser. Open one to carry on where you left off."
      />
      <MyDocuments />
    </SitePage>
  );
}
