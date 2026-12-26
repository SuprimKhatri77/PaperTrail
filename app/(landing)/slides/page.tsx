import { Cards, DownloadSimple, HardDrives, Note, Palette, PresentationChart } from "@phosphor-icons/react/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { Metadata, Route } from "next";

import { FaqItem } from "@/components/landing/faq-item";
import { Frame, Mark, Mono, Section, SectionHead } from "@/components/landing/frame";
import { KeyLink } from "@/components/landing/key-link";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { SlidesPreview } from "@/components/landing/slides-preview";
import { pageUrls } from "@/components/site/page-meta";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Kbd } from "@/components/ui/kbd";
import { slideStyles, styleLooks } from "@/lib/project-docs/slides";

/*
 * The slides' own page, as /proposal-report is the writer's: the real slide renderer playing a sample deck, what a
 * deck can hold, presenting (with its motion and point-by-point builds), the looks, and questions. "Make slides"
 * opens the tool at /tools/slides; defense slides start from the report in the writer.
 */

export const metadata: Metadata = {
  title: "Presentation slides for any class",
  description:
    "Make slides for a class presentation or your project defense: title, points, two columns, a big number, a quote, pictures and timelines, in eight looks. Present full screen with smooth transitions, or download PowerPoint or PDF. Free, no account.",
  ...pageUrls("/slides", { ownCard: true }),
};

const slidesTool = "/tools/slides" as Route;
const defenseSlides = "/tools/project-docs/slides" as Route;

const features: { title: string; text: string; Icon: Icon }[] = [
  {
    title: "Layouts for what you say",
    text: "A title slide with who presents and to whom, points, two columns, a big number, a quote, a picture, a timeline, a table and section breaks.",
    Icon: Cards,
  },
  {
    title: "Eight looks, your colour",
    text: "From a quiet journal to a chalkboard. Pick a highlight colour and light or dark paper; every slide follows.",
    Icon: Palette,
  },
  {
    title: "Present from the browser",
    text: "Full screen, with a soft fade between slides and points that come in one at a time when you want them to.",
    Icon: PresentationChart,
  },
  {
    title: "Notes only you see",
    text: "Write what to say under each slide. Press N while presenting to read them; they never show on the slide.",
    Icon: Note,
  },
  {
    title: "PowerPoint or PDF",
    text: "Download a PowerPoint file you can still edit, with the same fades, or a PDF to send or print.",
    Icon: DownloadSimple,
  },
  {
    title: "Saved in your browser",
    text: "No account. Close the tab and your slides are there when you come back on the same device.",
    Icon: HardDrives,
  },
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
      <main className="lp-hatch min-w-0 flex-1">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <section aria-labelledby="top-title" className="pt-10 sm:pt-14">
            <Frame className="lp-rise">
              <p className="border-b border-lp-line px-4 py-2.5 text-center text-[13px] text-ink-muted">
                Class presentations · Project defense · Free
              </p>
              <div className="px-5 pt-12 text-center sm:px-10 sm:pt-16">
                <h1
                  id="top-title"
                  className="mx-auto max-w-[18ch] text-[2.6rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-ink sm:text-[4rem]"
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
              <div className="px-4 pt-12 pb-8 sm:px-10 sm:pt-14 sm:pb-10">
                <SlidesPreview />
              </div>
            </Frame>
          </section>

          <Section id="features">
            <SectionHead
              id="features"
              title={
                <>
                  Everything a class deck <Mark>needs.</Mark>
                </>
              }
              lede="And nothing you have to fight with."
            />
            <Frame className="lp-reveal mt-10">
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
                {features.map(({ title, text, Icon }) => (
                  <li
                    key={title}
                    className="flex flex-col gap-2 border-b border-lp-line p-6 sm:nth-[odd]:border-r lg:border-r lg:nth-[odd]:border-r lg:nth-[3n]:border-r-0 sm:nth-last-[-n+2]:border-b-0 lg:nth-last-[-n+3]:border-b-0 max-sm:last:border-b-0"
                  >
                    <Icon size={20} aria-hidden className="text-ink-muted" />
                    <p className="mt-2 text-[15.5px] font-medium text-ink">{title}</p>
                    <p className="text-[13.5px] leading-relaxed text-ink-soft">{text}</p>
                  </li>
                ))}
              </ul>
            </Frame>
          </Section>

          <Section id="present" className="pt-4">
            <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <SectionHead
                id="present"
                title={
                  <>
                    Present it <Mark>from here.</Mark>
                  </>
                }
                lede="Open the deck full screen on the projector. Each slide fades in with a slight glide; turn on points one by one and they come in as you talk, so the room listens instead of reading ahead."
              />
              <Frame className="lp-reveal">
                <dl className="divide-y divide-lp-line">
                  {presentKeys.map(({ keys, does }) => (
                    <div key={does} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <dt className="text-[14px] text-ink-soft">{does}</dt>
                      <dd className="flex shrink-0 gap-1.5">
                        {keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Frame>
            </div>
          </Section>

          <Section id="looks" className="pt-4">
            <SectionHead
              id="looks"
              title={
                <>
                  Eight looks, <Mark>one click apart.</Mark>
                </>
              }
              lede="Switch any time; your words stay where they are. Try the colours in the deck above."
            />
            <Frame className="lp-reveal mt-10">
              <ul className="grid sm:grid-cols-2 lg:grid-cols-4">
                {slideStyles.map((style) => (
                  <li
                    key={style}
                    className="flex flex-col gap-1.5 border-b border-lp-line p-5 sm:nth-[odd]:border-r lg:border-r lg:nth-[4n]:border-r-0 sm:nth-last-[-n+2]:border-b-0 lg:nth-last-[-n+4]:border-b-0 max-sm:last:border-b-0"
                  >
                    <Mono>{String(slideStyles.indexOf(style) + 1).padStart(2, "0")}</Mono>
                    <p className="text-[15px] font-medium text-ink">{styleLooks[style].name}</p>
                    <p className="text-[13px] leading-relaxed text-ink-soft">{styleLooks[style].description}</p>
                  </li>
                ))}
              </ul>
            </Frame>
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
