"use client";

import { Check } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState } from "react";

import { documentNames, payment, prices, tierNames, type Tier } from "@/lib/pricing";
import type { DocKind } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

/*
 * The writer's tiers as pricing cards: pick the document at the top and each card shows its one price for it.
 * AI prompt is the one we recommend, so it stands out (inverted). Built-in AI is coming: it shows what it will do,
 * with no price and no button yet. The landing pages and /pricing show the same cards.
 */

const kinds: DocKind[] = ["proposal", "report", "internship"];

type TierCard = { key: Tier | "builtin"; name: string; line: string; features: string[]; recommended?: boolean };

const tiers: TierCard[] = [
  {
    key: "manual",
    name: tierNames.manual,
    line: "You write it; we lay it out.",
    features: [
      "Cover, approval letters, contents and lists, numbered as you write",
      "Gantt chart, use case, data flow and UML diagrams",
      "Word file and PDF, in your university's format",
      "10 downloads on up to 2 devices",
    ],
  },
  {
    key: "ai_prompt",
    name: tierNames.ai_prompt,
    line: "Your own AI drafts it with you.",
    recommended: true,
    features: [
      "Everything in Manual",
      "Write with AI: a prompt for ChatGPT, Claude or Gemini, built from your project",
      "Paste its reply and the chapters and diagrams fill in, with Undo",
    ],
  },
  {
    key: "builtin",
    name: "Built-in AI",
    line: "AI writes it right in the writer.",
    features: ["Everything in AI prompt", "No copying back and forth", "A fair amount of AI writing per document"],
  },
];

export function rupees(amount: number) {
  return `Rs ${amount}`;
}

/** Where a card's button goes: on /pricing, an email asking for that code; elsewhere, /pricing's how-to. */
function codeHref(kind: DocKind, tier: Tier, ask: "email" | "page"): string {
  if (ask === "page") return "/pricing#get-title";
  const subject = `Code for my ${documentNames[kind].toLowerCase()} (${tierNames[tier]})`;
  return `mailto:${payment.email}?subject=${encodeURIComponent(subject)}`;
}

/**
 * The document switch and the three tier cards. `ask` sets what "Get this code" does: "email" opens an email
 * (on /pricing, beside the how-to), "page" goes to /pricing.
 */
export function TierCards({ ask = "page", className }: { ask?: "email" | "page"; className?: string }) {
  const [kind, setKind] = useState<DocKind>("report");
  // Its own radio group: a page Next keeps hidden after you leave it (the home page's cards, on /pricing) stays in the
  // document, and with a shared name the two switches would uncheck each other.
  const group = useId();
  const picker = useRef<HTMLFieldSetElement>(null);
  // Where the picked tab is, for the one dark highlight that slides between the tabs. Until it is measured (and on
  // the server), the picked tab paints its own background. `slide` is false for the first placement and a resize.
  const [glide, setGlide] = useState<{ x: number; width: number; slide: boolean } | null>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const fieldset = picker.current;
    if (!fieldset) return;
    const place = (slide: boolean) => {
      const tab = fieldset.querySelector<HTMLElement>("input:checked + span");
      const rect = tab?.getBoundingClientRect();
      // Hidden (Next keeps a left page in the document, hidden): keep the last place until it shows again.
      if (!rect?.width) return;
      const outer = fieldset.getBoundingClientRect();
      setGlide({ x: rect.left - outer.left - fieldset.clientLeft, width: rect.width, slide });
      placed.current = true;
    };
    place(placed.current);
    // Fonts arriving, the window resizing or the page showing again move the tabs: follow without sliding.
    const observer = new ResizeObserver(() => place(false));
    observer.observe(fieldset);
    return () => observer.disconnect();
  }, [kind]);

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lp-line px-5 py-3">
        <span className="font-mono text-[11px] text-ink-muted">One code, one document · one-time</span>
        <fieldset
          ref={picker}
          data-glide={glide ? "" : undefined}
          className="group relative flex border border-lp-line"
        >
          <legend className="sr-only">Price for</legend>
          {glide ? (
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-y-0 left-0 bg-ink",
                glide.slide && "motion-safe:transition-[transform,width] motion-safe:duration-220 motion-safe:ease-out",
              )}
              style={{ transform: `translateX(${glide.x}px)`, width: glide.width }}
            />
          ) : null}
          {kinds.map((item) => (
            <label key={item} className="relative not-first-of-type:border-l not-first-of-type:border-lp-line">
              <input
                type="radio"
                name={group}
                value={item}
                checked={kind === item}
                onChange={() => setKind(item)}
                className="peer sr-only"
              />
              <span className="block cursor-pointer px-3 py-1.5 text-[13px] text-ink-soft transition-colors duration-200 select-none peer-not-checked:hover:text-ink peer-checked:bg-ink peer-checked:text-lp-panel group-data-glide:peer-checked:bg-transparent peer-focus-visible:ring-3 peer-focus-visible:ring-ink/20">
                {documentNames[item]}
              </span>
            </label>
          ))}
        </fieldset>
      </div>

      <ul className="grid md:grid-cols-3">
        {tiers.map((tier) => {
          const soon = tier.key === "builtin";
          const price = soon ? null : prices[kind][tier.key as Tier];
          return (
            <li
              key={tier.key}
              aria-label={soon ? `${tier.name}, coming soon` : tier.name}
              className={cn(
                "relative flex flex-col border-b border-lp-line p-6 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0",
                tier.recommended && "bg-ink text-lp-panel md:-my-px md:border-r-0",
                soon && "bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--lp-line)_6px_7px)]",
              )}
            >
              <div className="flex h-6 items-center justify-between gap-3">
                <h3 className={cn("text-[15px] font-medium", soon && "text-ink-soft")}>{tier.name}</h3>
                {tier.recommended ? (
                  <span className="bg-lp-mark px-1.5 py-0.5 font-mono text-[10px] text-ink">recommended</span>
                ) : null}
                {soon ? (
                  <span className="bg-lp-mark px-1.5 py-0.5 font-mono text-[10px] text-ink">coming soon</span>
                ) : null}
              </div>
              <p className={cn("mt-1 text-[13px]", tier.recommended ? "text-lp-panel/70" : "text-ink-soft")}>
                {tier.line}
              </p>

              <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1" aria-live="polite">
                {price === null ? (
                  <span className="text-[2.5rem] leading-none font-medium tracking-[-0.03em] text-ink-muted">Soon</span>
                ) : (
                  <>
                    <span
                      key={`${kind}-${price}`}
                      className="tabular animate-[rise_320ms_var(--ease-out)] text-[2.75rem] leading-none font-medium tracking-[-0.035em] whitespace-nowrap"
                    >
                      {rupees(price)}
                    </span>
                    <span
                      className={cn(
                        "text-[13px] whitespace-nowrap",
                        tier.recommended ? "text-lp-panel/60" : "text-ink-muted",
                      )}
                    >
                      per {documentNames[kind].toLowerCase()}
                    </span>
                  </>
                )}
              </p>

              {soon ? (
                <span
                  aria-disabled
                  className="mt-6 flex h-10 items-center justify-center border border-dashed border-lp-line-strong text-[14px] text-ink-muted"
                >
                  Coming soon
                </span>
              ) : (
                <CodeLink
                  href={codeHref(kind, tier.key as Tier, ask)}
                  className={cn(
                    "mt-6 flex h-10 items-center justify-center border text-[14px] font-medium transition-colors duration-200",
                    tier.recommended
                      ? "border-lp-panel bg-lp-panel text-ink hover:bg-lp-panel/85"
                      : "border-ink text-ink hover:bg-ink hover:text-lp-panel",
                  )}
                >
                  Get this code
                </CodeLink>
              )}

              <ul
                className={cn(
                  "mt-6 grid gap-2.5 text-[13px] leading-relaxed",
                  tier.recommended ? "text-lp-panel/80" : "text-ink-soft",
                )}
              >
                {tier.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check
                      size={14}
                      aria-hidden
                      className={cn("mt-[3px] shrink-0", tier.recommended ? "text-lp-mark" : "text-ink-muted")}
                    />
                    {feature}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CodeLink({ href, className, children }: { href: string; className: string; children: string }) {
  return href.startsWith("mailto:") ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href as Route} className={className}>
      {children}
    </Link>
  );
}
