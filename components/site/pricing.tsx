import { Check } from "@phosphor-icons/react/ssr";

import { documentNames, prices, tierNames, type Tier } from "@/lib/pricing";
import type { DocKind } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

/*
 * The writer's tiers, side by side: the landing page's pricing section and /pricing show the same three. Built-in AI
 * is coming, so it shows what it will do with a "Coming soon" label and no prices yet.
 */

const kinds: DocKind[] = ["proposal", "report", "internship"];

const tiers: { key: Tier | "builtin"; name: string; line: string; features: string[] }[] = [
  {
    key: "manual",
    name: tierNames.manual,
    line: "You write it; we lay it out.",
    features: [
      "Cover, approval letters, contents and lists, numbered as you write",
      "Gantt chart, use case, data flow and UML diagrams",
      "Word file and PDF, in your university's format",
    ],
  },
  {
    key: "ai_prompt",
    name: tierNames.ai_prompt,
    line: "Your own AI drafts it with you.",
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

/** The three tiers as columns; with `features`, what each one includes. */
export function TierCards({ features = false, className }: { features?: boolean; className?: string }) {
  return (
    <ul className={cn("grid border-lp-line md:grid-cols-3", className)}>
      {tiers.map((tier) => {
        const soon = tier.key === "builtin";
        return (
          <li
            key={tier.key}
            aria-label={soon ? `${tier.name}, coming soon` : tier.name}
            className="flex flex-col border-b border-lp-line p-5 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className={cn("text-[15px] font-medium", soon ? "text-ink-soft" : "text-ink")}>{tier.name}</h3>
              {soon ? <span className="bg-lp-mark px-1 font-mono text-[10px] text-ink">coming soon</span> : null}
            </div>
            <p className="mt-1 text-[13px] text-ink-soft">{tier.line}</p>
            <dl className="mt-4 grid gap-1.5 text-[14px]">
              {kinds.map((kind) => (
                <div key={kind} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-soft">{documentNames[kind]}</dt>
                  <dd className={cn("tabular font-mono text-[13px]", soon ? "text-ink-muted" : "text-ink")}>
                    {soon ? "soon" : rupees(prices[kind][tier.key as Tier])}
                  </dd>
                </div>
              ))}
            </dl>
            {features ? (
              <ul className="mt-5 grid gap-2 border-t border-lp-line pt-4 text-[13px] leading-relaxed text-ink-soft">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check size={14} aria-hidden className="mt-[3px] shrink-0 text-ink-muted" />
                    {feature}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
