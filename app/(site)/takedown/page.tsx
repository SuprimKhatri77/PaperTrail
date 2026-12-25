import type { Metadata } from "next";

import { ContactEmail, LegalList, LegalPage } from "@/components/site/legal";
import { pageUrls } from "@/components/site/page-meta";

export const metadata: Metadata = {
  title: "Takedown requests",
  description:
    "Own a paper or note on Hernehoraa, or found private details in one? How to ask us to remove it, and what happens next.",
  ...pageUrls("/takedown"),
};

export default function TakedownPage() {
  return (
    <LegalPage
      title="Takedown requests"
      description="If something on Hernehoraa is yours, or shouldn't be public, tell us and we'll take it down."
      href="/takedown"
      sections={[
        {
          title: "When to write to us",
          content: (
            <>
              <LegalList>
                <li>
                  You own a paper or note here (as its university, board, college or author) and don&apos;t want it
                  shared.
                </li>
                <li>A file shows someone&apos;s private details, such as a name, roll number or signature.</li>
                <li>A file is wrong: the wrong paper, year or subject, or pages are missing.</li>
              </LegalList>
            </>
          ),
        },

        {
          title: "What to send",
          content: (
            <>
              <p>
                Email <ContactEmail subject="Takedown request" /> with:
              </p>
              <LegalList>
                <li>the link to each page or file (copy it from your browser&apos;s address bar);</li>
                <li>who you are, and how the work is yours if you own it;</li>
                <li>what you&apos;d like: removed, or corrected.</li>
              </LegalList>
            </>
          ),
        },

        {
          title: "What happens next",
          content: (
            <>
              <p>
                We reply within 3 days. For a clear request from the owner, or a file with private details, we take it
                down first and look into it after. If we think a request is a mistake, we&apos;ll tell you why.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
