import type { Metadata, Route } from "next";

import { FaqItem } from "@/components/landing/faq-item";
import { Mark, Mono, Section, SectionHead } from "@/components/landing/frame";
import { KeyLink } from "@/components/landing/key-link";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { LayoutStrip, LookGrid } from "@/components/landing/slides-showcase";
import { SlidesPreview } from "@/components/landing/slides-preview";
import { pageUrls } from "@/components/site/page-meta";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Kbd } from "@/components/ui/kbd";
import { slideCss } from "@/components/project-docs/slide-view";

/*
 * The slides' own page, as /proposal-report is the writer's: the real slide renderer playing a sample deck, a slide
 * of each layout, presenting (with its motion and point-by-point builds), the looks, and questions. Few boxes: the
 * slides are the pictures, and the rest is type on the page. "Make slides" opens the tool at /tools/slides; defense
 * slides start from the report in the writer.
 */

export const metadata: Metadata = {
  title: "Presentation slides for any class",
  description:
    "Make slides for a class presentation or your project defense: title, points, two columns, a big number, a quote, pictures and timelines, in eight looks. Present full screen with smooth transitions, or download PowerPoint or PDF. Free, no account.",
  ...pageUrls("/slides", { ownCard: true }),
};

const slidesTool = "/tools/slides" as Route;
const defenseSlides = "/tools/project-docs/slides" as Route;

/** What else a deck does, as short lines (the layouts and looks have pictures of their own). */
const features: [string, string][] = [
  ["Notes only you see", "Write what to say under each slide. Press N while presenting to read them."],
  ["PowerPoint or PDF", "A PowerPoint you can still edit, with the same fades, or a PDF to send or print."],
  ["Saved in your browser", "No account. Close the tab and your slides are there when you come back."],
  ["Defense slides from your report", "Problem, objectives, diagrams, Gantt chart and results, made into slides."],
];

const presentKeys: { keys: string[]; does: string }[] = [
  { keys: ["→", "Space"], does: "Next slide, or the next point" },
  { keys: ["←"], does: "Back" },
  { keys: ["P"], does: "Points one by one, on or off" },
  { keys: ["N"], does: "Your notes" },
  { keys: ["B"], does: "Black screen, for questions" },
  { keys: ["Esc"], does: "Stop presenting" },
];

const faq: [string, string][] = [
  ["Is it free?", "Yes. Making slides, presenting and downloading the PowerPoint or PDF are free, with no account."],
  [
    "What about my project defense?",
    "Start from your report in the writer: the problem, objectives, methodology, diagrams, Gantt chart, results and conclusion become slides, ready to trim. Slides for any other class start blank.",
  ],
  [
    "Can I edit the PowerPoint afterwards?",
    "Yes. It's a standard .pptx with real text boxes, so you can keep working on it in PowerPoint, Keynote or Google Slides. Each slide carries a fade, as when you present here.",
  ],
  [
    "Can I present without the internet?",
    "Once the page has opened, presenting works offline. A downloaded PowerPoint or PDF works anywhere.",
  ],
  [
    "Do the animations get in the way?",
    "They're short and soft: a fade with a slight glide. Points one by one is off until you turn it on, and if your device asks for less motion, slides simply change.",
  ],
];

export default function SlidesPage() {
  return (
    <>
      <SiteNav />
      <main className="lp-hatch min-w-0 flex-1 overflow-x-clip">
        <style>{slideCss}</style>
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <section aria-labelledby="top-title" className="lp-rise pt-14 sm:pt-20">
            <div className="text-center">
              <Mono>Class presentations · Project defense · Free</Mono>
              <h1
                id="top-title"
                className="mx-auto mt-5 max-w-[18ch] text-[2.6rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-ink sm:text-[4rem]"
              >
                Slides for your class, <Mark sweep>ready to present.</Mark>
              </h1>
              <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                Type your points; the layout, the look and the numbering are done. Present full screen with soft
                transitions, or download PowerPoint or PDF.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <KeyLink href={slidesTool} shortcut="s" tone="dark">
                  Make slides
                </KeyLink>
                <KeyLink href={defenseSlides} shortcut="d">
                  Defense slides from your report
                </KeyLink>
              </div>
            </div>
            <div className="mx-auto mt-14 max-w-[1040px] sm:mt-16">
              <SlidesPreview />
            </div>
          </section>

          <Section id="layouts">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <SectionHead
                id="layouts"
                title={
                  <>
                    A slide for each <Mark>thing you say.</Mark>
                  </>
                }
                lede="Points, two columns, a big number, a quote, a timeline, a table, pictures and section breaks. Pick one; the spacing and sizes follow."
              />
              <Mono className="pb-1 max-sm:hidden">Scroll sideways →</Mono>
            </div>
            <div className="mt-10">
              <LayoutStrip />
            </div>
          </Section>

          <Section id="present" className="pt-4">
            <SectionHead
              id="present"
              title={
                <>
                  Present it <Mark>from here.</Mark>
                </>
              }
              lede="Full screen on the projector. Each slide fades in with a slight glide; turn on points one by one and they come in as you talk, so the room listens instead of reading ahead. On a phone, swipe."
            />
            <dl className="lp-reveal mt-10 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
              {presentKeys.map(({ keys, does }) => (
                <div key={does} className="grid content-start gap-3">
                  <dt className="flex gap-1.5">
                    {keys.map((key) => (
                      <Kbd key={key} className="h-9 min-w-9 px-2.5 text-[14px]">
                        {key}
                      </Kbd>
                    ))}
                  </dt>
                  <dd className="text-[13.5px] leading-snug text-ink-soft">{does}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="looks" className="pt-4">
            <SectionHead
              id="looks"
              title={
                <>
                  Eight looks, <Mark>one click apart.</Mark>
                </>
              }
              lede="Switch any time; your words stay where they are. Each takes your highlight colour, on light or dark paper."
            />
            <div className="mt-12">
              <LookGrid />
            </div>
          </Section>

          <Section id="more" className="pt-4">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <h2
                id="more-title"
                className="lp-reveal text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink"
              >
                And the rest <Mark>you&apos;d ask for</Mark>
              </h2>
              <dl className="lp-reveal grid gap-x-10 gap-y-7 sm:grid-cols-2">
                {features.map(([title, text]) => (
                  <div key={title} className="grid gap-1.5">
                    <dt className="text-[15px] font-medium text-ink">{title}</dt>
                    <dd className="text-[13.5px] leading-relaxed text-ink-soft">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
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
                <Mark>Slide banaune ho?</Mark>
                <br />
                Your first one is a title away.
              </h2>
              <ArrowLink href={slidesTool}>Make slides</ArrowLink>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
