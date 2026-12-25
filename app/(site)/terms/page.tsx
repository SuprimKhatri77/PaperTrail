import type { Metadata } from "next";
import Link from "next/link";

import { ContactEmail, LegalList, LegalPage } from "@/components/site/legal";
import { pageUrls } from "@/components/site/page-meta";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "The terms for using Hernehoraa: free for study, who owns the papers, what you agree to when you send one, and the limits of what we promise.",
  ...pageUrls("/terms"),
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      description="Hernehoraa is free. By using it you agree to these terms, written to be read."
      href="/terms"
      sections={[
        {
          title: "Using Hernehoraa",
          content: (
            <>
              <p>
                You can read, download and print the papers and notes for your own study, free. Please don&apos;t resell
                them or copy the library wholesale to another site.
              </p>
            </>
          ),
        },

        {
          title: "Who owns the papers",
          content: (
            <>
              <p>
                Question papers belong to the universities and boards that set them, and notes to the people who wrote
                them. We collect them so students can find them in one place. Hernehoraa isn&apos;t part of, or endorsed
                by, any university, college or board.
              </p>
              <p>
                If something here is yours and you want it removed, see{" "}
                <Link
                  href="/takedown"
                  className="font-medium text-ink underline underline-offset-4 hover:text-ink-soft"
                >
                  takedown requests
                </Link>
                .
              </p>
            </>
          ),
        },

        {
          title: "Sending us a paper",
          content: (
            <>
              <p>When you send a paper or note, you confirm that:</p>
              <LegalList>
                <li>you&apos;re allowed to share it, and</li>
                <li>it has no one&apos;s private details (such as a name or roll number on an answer sheet).</li>
              </LegalList>
              <p>
                You let us publish it on Hernehoraa, and change its title or details to fit the library. We may decline
                any submission.
              </p>
            </>
          ),
        },

        {
          title: "Please don't",
          content: (
            <>
              <LegalList>
                <li>upload anything harmful, illegal or not yours to share;</li>
                <li>try to break, overload or get around the limits of the site;</li>
                <li>pretend to be someone else.</li>
              </LegalList>
            </>
          ),
        },

        {
          title: "The tools",
          content: (
            <>
              <p>
                The project writer and the slides save your work in your browser. Keep your own copy (download the Word,
                PDF or PowerPoint file): clearing your browser&apos;s data deletes it, and we can&apos;t get it back.
              </p>
            </>
          ),
        },

        {
          title: "What we promise, and what we don't",
          content: (
            <>
              <p>
                We try to keep every paper complete and correctly labelled, but we can&apos;t guarantee it. Check
                important details, such as the syllabus or exam rules, with your college. Hernehoraa is provided as it
                is, and as far as the law allows, we aren&apos;t responsible for losses from using it or from it being
                unavailable.
              </p>
            </>
          ),
        },

        {
          title: "Changes",
          content: (
            <>
              <p>
                We may update these terms; the date at the top says when. Questions:{" "}
                <ContactEmail subject="Terms question" />.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
