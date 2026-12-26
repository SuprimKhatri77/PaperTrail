import { ArrowRight, ArrowSquareOut } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { FaqItem } from "@/components/landing/faq-item";
import { Frame, Mark, Mono, Section, SectionHead } from "@/components/landing/frame";
import { KeyLink } from "@/components/landing/key-link";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { HeroDesk } from "@/components/file-tools/hero-desk";
import { ToolTiles } from "@/components/file-tools/tool-cards";
import { sharedFaq } from "@/components/file-tools/tool-page";
import { toolIcons } from "@/components/file-tools/tool-icon";
import { JsonLd } from "@/components/site/json-ld";
import { pageUrls } from "@/components/site/page-meta";
import { ArrowLink } from "@/components/ui/arrow-link";
import { fileToolHref, fileTools, fileToolsHref } from "@/lib/file-tools/catalog";
import { formatBytes } from "@/lib/file-tools/files";
import { formPresets } from "@/lib/file-tools/presets";
import { papersHref } from "@/lib/catalog/explore";
import { absoluteUrl } from "@/lib/site";

/*
 * The file tools' own page, like /proposal-report is the writer's: what they are, each tool, the form sizes they
 * know, and why they're safe to use. Every tool is free and runs in the browser.
 */

export const metadata: Metadata = {
  title: "Free file tools: compress, resize, crop, convert and merge",
  description:
    "Free tools for everyday files: compress a photo to 200 KB for a form, resize, crop, convert JPG and PNG, turn photos into a PDF, merge or compress PDFs. In your browser; nothing is uploaded.",
  ...pageUrls(fileToolsHref, { ownCard: true }),
};

const facts = [
  {
    title: "Nothing leaves your device",
    text: "Your photos and PDFs are worked on inside your browser. They never reach our server, and nothing is kept.",
  },
  {
    title: "Sized for Nepali forms",
    text: "Presets for entrance and job forms, each taken from the form's own official page, linked so you can check.",
  },
  {
    title: "Made for your phone",
    text: "Pick from your gallery, share the result straight to WhatsApp or Drive. Opened once, it works offline too.",
  },
];

const faq: [string, string][] = [
  [
    "Why are these free?",
    "Because they cost us nothing to run: your own phone or computer does the work. Hernehoraa's paid part is the report writer's downloads.",
  ],
  ...sharedFaq.filter(([question]) => question !== "Is it free?"),
  ["Is a tool missing?", "Tell us on WhatsApp what you needed it for. We add the ones people ask for."],
];

export default function ToolsPage() {
  return (
    <>
      <SiteNav />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Free file tools",
          itemListElement: fileTools.map((tool, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: tool.name,
            url: absoluteUrl(fileToolHref(tool.slug)),
          })),
        }}
      />
      <main className="lp-hatch min-w-0 flex-1">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <section aria-labelledby="top-title" className="pt-10 sm:pt-14">
            <Frame className="lp-rise">
              <div className="grid grid-cols-1 items-center gap-10 px-5 py-10 sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
                <div>
                  <Mono>Free file tools · {fileTools.length} tools</Mono>
                  <h1
                    id="top-title"
                    className="mt-4 max-w-[15ch] text-[2.5rem] leading-[1.06] font-medium tracking-[-0.035em] text-balance text-ink sm:text-[3.5rem]"
                  >
                    Shrink, crop and merge files, <Mark sweep>without uploading them.</Mark>
                  </h1>
                  <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                    Get a photo under 200 KB for a form, turn pages into one PDF, crop, resize or convert. It all
                    happens in your browser, so your files never leave your phone or computer.
                  </p>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <KeyLink href={fileToolHref("compress-image") as Route} shortcut="c" tone="dark">
                      Compress a photo
                    </KeyLink>
                    <KeyLink href={fileToolHref("image-to-pdf") as Route} shortcut="p">
                      Photos to PDF
                    </KeyLink>
                  </div>
                  <ul className="mt-8 flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-[12px] text-ink-muted">
                    {["Free", "No sign-up", "Nothing uploaded", "Works offline"].map((fact) => (
                      <li key={fact} className="flex items-center gap-1.5">
                        <span aria-hidden className="size-1 rounded-full bg-ink-muted/70" />
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>
                <HeroDesk />
              </div>
              <nav aria-label="All free tools" className="border-t border-lp-line">
                <ul className="grid grid-cols-2 sm:grid-cols-4">
                  {fileTools.map((tool) => {
                    const Icon = toolIcons[tool.slug];
                    return (
                      <li
                        key={tool.slug}
                        className="border-r border-b border-lp-line [&:nth-child(2n)]:border-r-0 sm:[&:nth-child(2n)]:border-r sm:[&:nth-child(4n)]:border-r-0 sm:[&:nth-last-child(-n+4)]:border-b-0 [&:nth-last-child(-n+2)]:border-b-0"
                      >
                        <Link
                          href={fileToolHref(tool.slug) as Route}
                          className="group flex items-center gap-2.5 px-4 py-3.5 text-[13.5px] text-ink-soft transition-colors hover:bg-paper hover:text-ink focus-visible:bg-paper sm:px-5"
                        >
                          <Icon size={16} aria-hidden className="shrink-0 text-ink-muted group-hover:text-ink" />
                          <span className="min-w-0 flex-1 leading-snug">{tool.name}</span>
                          <ArrowRight
                            size={12}
                            aria-hidden
                            className="shrink-0 text-ink-muted opacity-0 transition-[opacity,transform] duration-200 ease-out group-hover:translate-x-0.5 group-hover:opacity-100"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </Frame>
          </section>

          <Section id="images" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <SectionHead
              id="images"
              title={
                <>
                  For <Mark>photos</Mark>
                </>
              }
              lede="Many at once, in any order you like."
            />
            <div className="lp-reveal mt-8">
              <ToolTiles only={fileTools.filter((tool) => tool.group === "image").map((tool) => tool.slug)} />
            </div>
          </Section>

          <Section id="pdfs" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <SectionHead
              id="pdfs"
              title={
                <>
                  For <Mark>PDFs</Mark>
                </>
              }
              lede="Assignments, scans and certificates, ready to upload or email."
            />
            <div className="lp-reveal mt-8">
              <ToolTiles only={fileTools.filter((tool) => tool.group === "pdf").map((tool) => tool.slug)} />
            </div>
          </Section>

          <Section id="why" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <Frame className="lp-reveal">
              <ul className="grid sm:grid-cols-3">
                {facts.map((fact) => (
                  <li
                    key={fact.title}
                    className="border-b border-lp-line p-5 last:border-b-0 sm:border-b-0 sm:not-first:border-l sm:p-6"
                  >
                    <h2
                      id={fact.title === facts[0]!.title ? "why-title" : undefined}
                      className="text-[15px] font-medium text-ink"
                    >
                      {fact.title}
                    </h2>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">{fact.text}</p>
                  </li>
                ))}
              </ul>
            </Frame>
          </Section>

          <Section id="sizes" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <SectionHead
              id="sizes"
              title={
                <>
                  Photo sizes <Mark>forms ask for</Mark>
                </>
              }
              lede="What each form's own page says, as we last checked it (December 2026). Pick one in the compressor and it's set for you."
            />
            <Frame className="lp-reveal mt-8 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-lp-line font-mono text-[11px] text-ink-muted">
                    <th scope="col" className="px-5 py-3 font-normal">
                      Form
                    </th>
                    <th scope="col" className="px-5 py-3 font-normal">
                      Size
                    </th>
                    <th scope="col" className="px-5 py-3 font-normal">
                      Official source
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {formPresets.map((preset) => (
                    <tr key={preset.id} className="border-b border-lp-line last:border-b-0">
                      <td className="px-5 py-3.5 text-ink">
                        {preset.label}
                        {preset.note ? (
                          <span className="mt-0.5 block text-[12.5px] text-ink-muted">{preset.note}</span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[12.5px] whitespace-nowrap text-ink-soft">
                        under {formatBytes(preset.maxBytes)}
                        {preset.size ? (
                          <span className="block text-ink-muted">
                            {preset.size.width} × {preset.size.height} px
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5">
                        <a
                          href={preset.source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`“${preset.source.quote}”`}
                          className="inline-flex items-center gap-1 text-ink-soft underline decoration-lp-line underline-offset-4 transition-colors hover:text-ink"
                        >
                          {new URL(preset.source.url).hostname}
                          <ArrowSquareOut size={11} aria-hidden />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Frame>
            <p className="mt-4 flex justify-end">
              <ArrowLink href={fileToolHref("compress-image") as Route}>Compress a photo to one of these</ArrowLink>
            </p>
          </Section>

          <Section id="questions" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <h2
                id="questions-title"
                className="lp-reveal text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-ink"
              >
                Good to <Mark>know</Mark>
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

          <section aria-labelledby="more-title" className="pt-16 pb-20 sm:pt-20 sm:pb-24">
            <div className="lp-reveal flex flex-wrap items-end justify-between gap-6">
              <div>
                <Mono>Also on Hernehoraa</Mono>
                <h2
                  id="more-title"
                  className="mt-2 text-[2rem] leading-[1.1] font-medium tracking-[-0.03em] text-ink sm:text-[2.5rem]"
                >
                  Past papers, your report&rsquo;s format, <Mark>and your slides.</Mark>
                </h2>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <ArrowLink href={papersHref as Route}>Past papers</ArrowLink>
                <ArrowLink href={"/proposal-report" as Route}>Report writer</ArrowLink>
                <ArrowLink href={"/slides" as Route}>Slides</ArrowLink>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
