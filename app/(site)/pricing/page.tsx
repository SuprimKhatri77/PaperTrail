import type { Metadata, Route } from "next";
import Link from "next/link";

import { FaqItem } from "@/components/landing/faq-item";
import { Frame, Mono } from "@/components/landing/frame";
import { pageUrls } from "@/components/site/page-meta";
import { PageBody, PageTitle, SitePage } from "@/components/site/page";
import { TierCards } from "@/components/site/pricing";
import { maxDevices } from "@/lib/codes/rules";
import { payment } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Past papers, notes and slides are free. The proposal and report writer is free to write in; a code for your document unlocks its Word and PDF downloads.",
  ...pageUrls("/pricing"),
};

const free = [
  ["Every paper and note", "View and download them all, with no account."],
  ["Presentation slides", "Slides for any class, with PowerPoint and PDF."],
  ["Writing and the preview", "Write your whole proposal or report and see its pages as you go."],
  ["Your drafts", "Kept in your browser, with a draft file to carry them to another device."],
];

const steps: [string, string][] = [
  [
    "Tell us what you need",
    "Message us on WhatsApp or by email: the document (proposal, report or internship report) and the tier.",
  ],
  ["Pay by eSewa or Khalti", "We send you our QR code. Pay, then send us the screenshot."],
  ["Get your code", "We reply with your code: twelve letters and numbers after HH."],
  ["Download", "In the writer, press Word or Save as PDF and enter the code once. The browser remembers it."],
];

const faq: [string, string][] = [
  [
    "What does one code cover?",
    `One document: your group's proposal, report or internship report, whichever the code is for. Use it on up to ${maxDevices} devices and download up to 10 times, so you can fix things after your supervisor reads it.`,
  ],
  [
    "Can I keep editing after I download?",
    "Yes. Change chapters, add diagrams, rewrite whole parts and download again with the same code. A typo in the title or a name can be fixed once.",
  ],
  [
    "Can my friend use my code?",
    "No. A code belongs to the first project it downloads: another group's title, names or text won't open with it.",
  ],
  [
    "My laptop broke. Is my code gone?",
    "No. Message us with your code and we'll let it work on your new device. Keep your draft file too, so your writing comes with you.",
  ],
  [
    "Is the preview the real thing?",
    "Yes: the preview shows the pages as they print. It carries a watermark; your downloads don't.",
  ],
];

export default function PricingPage() {
  return (
    <SitePage crumbs={[{ label: "Pricing" }]}>
      <PageTitle
        title="Pricing"
        description="Papers, notes and slides are free. The proposal and report writer is free to write in; a code for your document unlocks its downloads."
      />
      <PageBody className="gap-10 px-4 py-8 sm:px-6">
        <section aria-labelledby="tiers-title">
          <h2 id="tiers-title" className="sr-only">
            The writer&rsquo;s tiers
          </h2>
          <Frame>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lp-line px-5 py-3">
              <Mono>One code, one document · Nepali rupees</Mono>
              <Link
                href={"/tools/project-docs" as Route}
                className="text-[13px] text-ink underline underline-offset-4 hover:text-ink-soft"
              >
                Open the writer
              </Link>
            </div>
            <TierCards features />
          </Frame>
        </section>

        <section aria-labelledby="free-title" className="max-w-3xl">
          <h2 id="free-title" className="text-lg font-medium text-ink">
            Free, with no account
          </h2>
          <dl className="mt-3 border-t border-lp-line">
            {free.map(([term, detail]) => (
              <div key={term} className="grid gap-1 border-b border-lp-line py-3 sm:grid-cols-[220px_1fr] sm:gap-6">
                <dt className="text-[15px] text-ink">{term}</dt>
                <dd className="text-[15px] leading-relaxed text-ink-soft">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="get-title" className="max-w-3xl">
          <h2 id="get-title" className="text-lg font-medium text-ink">
            How to get a code
          </h2>
          <ol className="mt-4 grid gap-4">
            {steps.map(([title, detail], index) => (
              <li key={title} className="grid grid-cols-[2rem_1fr] gap-x-2">
                <span className="font-mono text-[12px] text-ink-muted">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <p className="text-[15px] text-ink">{title}</p>
                  <p className="mt-0.5 text-[14px] leading-relaxed text-ink-soft">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <dl className="mt-6 grid gap-px border border-lp-line bg-lp-line sm:grid-cols-2">
            <div className="bg-lp-panel px-5 py-4">
              <dt>
                <Mono>WhatsApp</Mono>
              </dt>
              <dd className="mt-1 font-mono text-[15px] text-ink">
                {payment.whatsapp}
                {payment.whatsappPlaceholder ? (
                  <span className="ml-2 font-sans text-[12px] text-ink-muted">number coming soon</span>
                ) : null}
              </dd>
            </div>
            <div className="bg-lp-panel px-5 py-4">
              <dt>
                <Mono>Email</Mono>
              </dt>
              <dd className="mt-1 text-[15px]">
                <a
                  href={`mailto:${payment.email}?subject=${encodeURIComponent("A code for the writer")}`}
                  className="text-ink underline underline-offset-4 hover:text-ink-soft"
                >
                  {payment.email}
                </a>
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="pricing-faq-title" className="max-w-3xl">
          <h2 id="pricing-faq-title" className="text-lg font-medium text-ink">
            Questions about codes
          </h2>
          <div className="mt-3 border-t border-lp-line">
            {faq.map(([question, answer]) => (
              <FaqItem key={question} question={question} className="border-b border-lp-line">
                {answer}
              </FaqItem>
            ))}
          </div>
        </section>
      </PageBody>
    </SitePage>
  );
}
