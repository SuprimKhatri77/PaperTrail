import type { Metadata, Route } from "next";

import { FaqItem } from "@/components/landing/faq-item";
import { Frame, Mark, Mono, Section, SectionHead } from "@/components/landing/frame";
import { KeyLink } from "@/components/landing/key-link";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { Clip } from "@/components/product/clip";
import { Laptop } from "@/components/product/laptop";
import { heroLaptopId, WriterScenes, type Scene } from "@/components/product/writer-scenes";
import { pageUrls } from "@/components/site/page-meta";
import { TierCards } from "@/components/site/pricing";
import { ArrowLink } from "@/components/ui/arrow-link";
import { formatGroups, universities as formats, offersKind, writerHref } from "@/lib/project-docs/universities";

/*
 * The writer's own page, before the tool: what it does, scene by scene, shown in clips of the real app inside a
 * laptop. "Start writing" opens the tool, whose address doesn't change.
 */

export const metadata: Metadata = {
  title: "Project proposal and report writer",
  description:
    "Write your project proposal, final report or internship report in your university's format: the cover, approval letters, contents, numbered headings, captions and diagrams are done for you. Word and PDF.",
  ...pageUrls("/proposal-report", { ownCard: true }),
};

const hero: Scene = {
  clip: "hero",
  label: "A finished report's pages scrolling past in the writer",
  title: "",
  text: "",
};

const scenes: Scene[] = [
  {
    clip: "format",
    label: "The writer switching a report to Tribhuvan University's BSc CSIT format",
    title: "Your university's format, picked once.",
    text: "Pick your university and program. The margins, the fonts, the cover and the chapters follow your faculty's rules, and switching keeps what you wrote.",
  },
  {
    clip: "details",
    label: "Typing the project title and students' names, and the cover filling in",
    title: "Type your names once.",
    text: "The title, your group and your supervisor go in one place. The cover, the approval letters and the declaration fill themselves, and stay in step.",
  },
  {
    clip: "ai",
    label: "Pasting an AI agent's reply and the chapters filling in the pages",
    title: "Write it, or let your AI draft it.",
    text: "Write each part yourself, or use Write with AI: a prompt for ChatGPT, Claude or Gemini built from your project. Paste its reply and the pages fill, with Undo.",
  },
  {
    clip: "diagrams",
    label: "A use case diagram drawn in the pages from its lists",
    title: "Diagrams as you type.",
    text: "Use case, data flow, ER and class diagrams and the Gantt chart, drawn in your pages from simple lists, or on a canvas when you want them just so.",
  },
  {
    clip: "pages",
    label: "Scrolling through the report's pages: cover, approval, contents and a chapter",
    title: "The pages you'll hand in.",
    text: "A4, Times New Roman, the binding margin, numbered headings and captions, and the contents with page numbers, as they print.",
  },
  {
    clip: "download",
    label: "Entering a code and downloading the Word file",
    title: "Word or PDF, when it's ready.",
    text: "Enter your code once and download. Fix things after your supervisor reads it and download again; your defense slides come from the same report.",
  },
];

const faq: [string, string][] = [
  [
    "Do I need an account?",
    "No. Your draft stays in your browser. Save a draft file to carry it to another device or to a friend in your group.",
  ],
  [
    "Is the writing free?",
    "Yes: write the whole thing and see every page as you go. A code for your document unlocks its Word and PDF downloads.",
  ],
  [
    "Will my supervisor accept it?",
    "The layout follows your university's format rules. What you write in it is yours to check: read it through before you hand it in.",
  ],
  [
    "Can I edit the Word file afterwards?",
    "Yes. It's a normal Word file with real headings, captions and a contents table, so you can keep working on it in Word.",
  ],
];

export default function ProposalReportPage() {
  const writer = writerHref() as Route;
  return (
    <>
      <SiteNav />
      <main className="lp-hatch min-w-0 flex-1">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <section aria-labelledby="top-title" className="pt-10 sm:pt-14">
            <Frame className="lp-rise">
              <p className="border-b border-lp-line px-4 py-2.5 text-center text-[13px] text-ink-muted">
                Proposal · Report · Internship report
              </p>
              <div className="px-5 pt-12 text-center sm:px-10 sm:pt-16">
                <h1
                  id="top-title"
                  className="mx-auto max-w-[20ch] text-[2.6rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-ink sm:text-[4rem]"
                >
                  Your report, <Mark sweep>in your university&rsquo;s format.</Mark>
                </h1>
                <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                  You write the chapters. The cover, approval letters, contents, numbered headings, captions and
                  diagrams come out ready to hand in.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <KeyLink href={writer} shortcut="w" tone="dark">
                    Start writing
                  </KeyLink>
                  <KeyLink href={"/pricing" as Route} shortcut="p">
                    See pricing
                  </KeyLink>
                </div>
              </div>
              <div className="px-4 pt-12 pb-0 sm:px-12 sm:pt-16">
                {/* On wide screens this is a stand-in: the scenes' laptop starts here and flies down (writer-scenes). */}
                <Laptop id={heroLaptopId} className="max-w-[960px] translate-y-px lg:motion-safe:invisible">
                  <div className="size-full lg:motion-safe:hidden">
                    <Clip name={hero.clip} label={hero.label} eager />
                  </div>
                </Laptop>
              </div>
            </Frame>
          </section>

          <Section id="scenes">
            <WriterScenes
              hero={hero}
              scenes={scenes}
              intro={
                <SectionHead
                  id="scenes"
                  title={
                    <>
                      Six steps from blank page <Mark>to hand-in.</Mark>
                    </>
                  }
                  lede="Each one shown in the writer itself."
                />
              }
            />
          </Section>

          <Section id="formats" className="pt-4">
            <SectionHead
              id="formats"
              title={
                <>
                  The formats it <Mark>knows by heart.</Mark>
                </>
              }
              lede="Each follows its university's format rules, down to the margins and the order of the pages."
            />
            <Frame className="lp-reveal mt-10">
              <ul className="grid sm:grid-cols-2">
                {formatGroups.flatMap((group) =>
                  group.formats.map((key) => (
                    <li
                      key={key}
                      className="flex flex-col border-b border-lp-line p-5 sm:nth-[odd]:border-r sm:nth-last-[-n+2]:border-b-0 max-sm:last:border-b-0"
                    >
                      <Mono>{group.name}</Mono>
                      <p className="mt-2 text-[15px] font-medium text-ink">{formats[key].programme}</p>
                      <p className="mt-0.5 text-[13px] text-ink-soft">{formats[key].programmeName}</p>
                      <p className="mt-3 text-[13px] text-ink-muted">
                        {["Proposal", "Report", offersKind(key, "internship") ? "Internship report" : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  )),
                )}
              </ul>
            </Frame>
          </Section>

          <Section id="price" className="pt-4">
            <SectionHead
              id="price"
              title={
                <>
                  Free to write. <Mark>One code to download.</Mark>
                </>
              }
              lede="Pay once for your document by eSewa or Khalti, then fix and download again until you hand it in."
            />
            <Frame className="lp-reveal mt-10">
              <TierCards />
            </Frame>
            <p className="mt-4 text-right">
              <ArrowLink href={"/pricing" as Route}>See what a code covers</ArrowLink>
            </p>
          </Section>

          <Section id="questions" className="pt-4">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <h2
                id="questions-title"
                className="lp-reveal text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink"
              >
                Before you <Mark>start</Mark>
              </h2>
              <div className="border-t border-lp-line">
                {faq.map(([question, answer], index) => (
                  <FaqItem
                    key={question}
                    question={question}
                    defaultOpen={index === 0}
                    className="border-b border-lp-line"
                  >
                    {answer}
                  </FaqItem>
                ))}
              </div>
            </div>
          </Section>

          <section aria-labelledby="go-title" className="pb-20">
            <div className="lp-reveal flex flex-wrap items-end justify-between gap-6">
              <h2
                id="go-title"
                className="text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink sm:text-[3rem]"
              >
                <Mark>Report lekhna suru garaun?</Mark>
                <br />
                Your cover is a title away.
              </h2>
              <ArrowLink href={writer}>Start writing</ArrowLink>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
