import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { FaqItem } from "@/components/landing/faq-item";
import { Frame, Mark, Mono, Section } from "@/components/landing/frame";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { ToolSlugProvider } from "@/components/file-tools/parts";
import { ToolList } from "@/components/file-tools/tool-cards";
import { breadcrumbJsonLd, JsonLd } from "@/components/site/json-ld";
import { fileTool, fileToolHref, fileToolsHref, type FileToolSlug } from "@/lib/file-tools/catalog";
import { absoluteUrl } from "@/lib/site";

/*
 * One file tool's page, around the tool itself (a client component): the heading, the framed tool, three steps,
 * a short FAQ and the other tools. Server-rendered, so the words are in the page for search engines before the
 * tool's script loads.
 */

export type Step = { title: string; text: string };

export function ToolPage({
  slug,
  steps,
  faq,
  children,
}: {
  slug: FileToolSlug;
  steps: [Step, Step, Step];
  faq: [string, string][];
  children: ReactNode;
}) {
  const tool = fileTool(slug);
  const href = fileToolHref(slug);
  return (
    <>
      <SiteNav />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: tool.name,
          url: absoluteUrl(href),
          description: tool.description,
          applicationCategory: "UtilitiesApplication",
          operatingSystem: "Any (runs in the browser)",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "NPR" },
        }}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { label: "Free tools", href: fileToolsHref },
          { label: tool.name, href },
        ])}
      />
      <main className="lp-hatch min-w-0 flex-1">
        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <header className="pt-8 sm:pt-12">
            <nav aria-label="Breadcrumb" className="lp-rise">
              <ol className="flex items-center gap-2 font-mono text-[11.5px] text-ink-muted">
                <li>
                  <Link href={fileToolsHref as Route} className="transition-colors hover:text-ink">
                    Free tools
                  </Link>
                </li>
                <li aria-hidden>/</li>
                <li aria-current="page" className="text-ink-soft">
                  {tool.name}
                </li>
              </ol>
            </nav>
            <div className="lp-rise mt-5 flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-0">
                <h1 className="max-w-[22ch] text-[2rem] leading-[1.08] font-medium tracking-[-0.03em] text-balance text-ink sm:text-[2.75rem]">
                  {tool.title}
                </h1>
                <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-soft">{tool.summary}</p>
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] text-ink-muted">
                {["Free", "No sign-up", "Nothing uploaded", "Works offline"].map((fact) => (
                  <li
                    key={fact}
                    className="flex items-center gap-1.5 before:size-1 before:rounded-full before:bg-ink-muted/60"
                  >
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </header>

          <section aria-label={tool.name} className="pt-8">
            <Frame className="lp-rise">
              <ToolSlugProvider slug={slug}>{children}</ToolSlugProvider>
              <ol aria-label="How it works" className="grid border-t border-lp-line bg-lp-bg/40 sm:grid-cols-3">
                {steps.map((step, index) => (
                  <li
                    key={step.title}
                    className="flex gap-3 border-b border-lp-line px-4 py-4 last:border-b-0 sm:border-b-0 sm:px-5 sm:not-first:border-l"
                  >
                    <Mono className="mt-0.5 shrink-0">{String(index + 1).padStart(2, "0")}</Mono>
                    <span>
                      <span className="block text-[13.5px] font-medium text-ink">{step.title}</span>
                      <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-soft">{step.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Frame>
          </section>

          <Section id="questions" className="pt-16 pb-0 sm:pt-20 sm:pb-0">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <h2
                id="questions-title"
                className="lp-reveal text-[2rem] leading-[1.1] font-medium tracking-[-0.02em] text-ink"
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

          <Section id="more" className="pt-16 pb-20 sm:pt-20 sm:pb-24">
            <div className="lp-reveal flex flex-wrap items-end justify-between gap-4">
              <h2 id="more-title" className="text-[1.6rem] leading-[1.15] font-medium tracking-[-0.02em] text-ink">
                More free tools
              </h2>
              <Link
                href={fileToolsHref as Route}
                className="font-mono text-[12px] text-ink-muted underline decoration-lp-line underline-offset-4 transition-colors hover:text-ink"
              >
                All tools →
              </Link>
            </div>
            <div className="lp-reveal mt-6">
              <ToolList except={slug} />
            </div>
          </Section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

/** Questions every file tool answers the same way. Tools add their own first. */
export const sharedFaq: [string, string][] = [
  [
    "Are my files uploaded anywhere?",
    "No. The work happens in your browser, on your phone or computer. Your files never reach our server, and nothing is kept after you close the page.",
  ],
  ["Is it free?", "Yes, with no sign-up, no watermark and no daily limit."],
  [
    "Does it work on a phone?",
    "Yes. Pick photos from your gallery or camera, and share the result straight to WhatsApp, Drive or email. Once you've opened a tool, it also works without internet.",
  ],
];
