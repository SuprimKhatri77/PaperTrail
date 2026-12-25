import type { Metadata } from "next";

import { ContactEmail, LegalList, LegalPage } from "@/components/site/legal";
import { pageUrls } from "@/components/site/page-meta";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What Hernehoraa collects when you browse, download or send a paper, what stays on your device, and how to ask us to delete it.",
  ...pageUrls("/privacy"),
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      description="You can read and download everything here without an account. This page says what little we keep, and why."
      href="/privacy"
      sections={[
        {
          title: "In short",
          content: (
            <>
              <LegalList>
                <li>No account is needed to browse, read or download.</li>
                <li>No ads, and we never sell or share your data for marketing.</li>
                <li>No cookies for visitors. Only the people who run the site get a sign-in cookie.</li>
                <li>Your projects and slides stay in your own browser.</li>
              </LegalList>
            </>
          ),
        },

        {
          title: "What we collect",
          content: (
            <>
              <p>
                <strong className="font-medium text-ink">Page visits.</strong> We count visits with Umami and Vercel Web
                Analytics, which work without cookies and don&apos;t identify you. They see the page, the site you came
                from, your browser and device type, and your country.
              </p>
              <p>
                <strong className="font-medium text-ink">View and download counts.</strong> To count each visitor once,
                and to stop anyone flooding the search, requests or submissions, we use a scrambled form of your IP
                address (a keyed hash that can&apos;t be turned back into the address). It lives only in our short-term
                cache and expires on its own: within an hour for limits, and after 180 days at most for a paper you
                asked for.
              </p>
              <p>
                <strong className="font-medium text-ink">&ldquo;Request this paper&rdquo;.</strong> We keep only how
                many times each paper was asked for, never who asked.
              </p>
              <p>
                <strong className="font-medium text-ink">Papers you send us.</strong> The files and their details
                (subject, year), plus your name and email only if you give them. We use them to review the paper and, if
                needed, to contact you about it.
              </p>
              <p>
                <strong className="font-medium text-ink">Errors.</strong> When something breaks, an error report goes to
                Sentry: what went wrong, on which page, in which browser. Personal data is turned off in those reports.
              </p>
              <p>
                <strong className="font-medium text-ink">Accounts for the people who run the site.</strong> Their name,
                email and sign-in sessions (including the IP address and browser of each session). Visitors have no
                account.
              </p>
            </>
          ),
        },

        {
          title: "What stays on your device",
          content: (
            <>
              <p>
                The project proposal and report writer, the slides, your light or dark theme, and the papers you asked
                for are saved in your browser&apos;s own storage. They aren&apos;t sent to us, and clearing your
                browser&apos;s site data removes them.
              </p>
              <p>
                Picture search in the slides goes straight from your browser to Openverse, so Openverse sees the words
                you search for.
              </p>
            </>
          ),
        },

        {
          title: "Who helps us run the site",
          content: (
            <>
              <p>These services handle data for us, only to run Hernehoraa:</p>
              <LegalList>
                <li>Vercel: hosting and visit counts.</li>
                <li>A managed Postgres database: the papers, notes and submissions.</li>
                <li>Upstash: the short-term cache for counts and limits.</li>
                <li>UploadThing: storage for paper files.</li>
                <li>Umami: visit counts.</li>
                <li>Sentry: error reports.</li>
                <li>An email service: sign-in and password emails for the people who run the site.</li>
              </LegalList>
            </>
          ),
        },

        {
          title: "Your choices",
          content: (
            <>
              <p>
                Ask us what we hold about you, or to delete it (for example a paper you sent with your email), at{" "}
                <ContactEmail subject="Privacy request" />. We&apos;ll reply as soon as we can.
              </p>
            </>
          ),
        },

        {
          title: "Changes",
          content: (
            <>
              <p>
                If this changes, we&apos;ll update this page and the date at the top. Questions:{" "}
                <ContactEmail subject="Privacy question" />.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
