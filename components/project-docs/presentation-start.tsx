"use client";

import { ArrowLeft, ArrowRight, ArrowSquareOut, Copy, Sparkle } from "@phosphor-icons/react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import type { Slide } from "@/lib/project-docs/slides";
import {
  blankStructure,
  type Density,
  densities,
  slideCount,
  slidesFromReply,
  slidesPrompt,
  structureOf,
  type StructureKey,
  structures,
  structureSlides,
} from "@/lib/project-docs/slides-prompt";
import { cn } from "@/lib/utils";

import { prefilledHref, providers } from "./agent-menu";
import { type Tile, Tiles } from "./start-screen";

/*
 * The Slides tool's start: pick a structure (or blank), then either start
 * filling it in, or have your own AI write the words. For that, a prompt made
 * from the structure, the topic, how many slides and how much on each, copied
 * and opened in ChatGPT, Claude or Gemini; its reply pasted back here becomes
 * the slides. The look is the deck's style, picked after (slides-prompt.ts).
 */

const structureTiles: Tile<StructureKey>[] = [blankStructure, ...structures].map((structure) => ({
  value: structure.key,
  label: structure.name,
  hint: (
    <>
      {structure.hint} <span className="font-mono text-[11px]">{structure.slides.length} slides</span>
    </>
  ),
}));

async function copy(text: string, then: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Prompt copied", { description: then, duration: 8000 });
  } catch {
    toast.error("Couldn't copy the prompt", { description: "Open Show the prompt and copy it from there." });
  }
}

export function PresentationStart({
  current,
  onStart,
  onCancel,
  onChat,
}: {
  /** The slides open now (their title slide's names carry over to an AI's slides), or none on a first visit. */
  current: Slide[];
  /** Starts the deck with these slides. */
  onStart: (slides: Slide[], from: "structure" | "reply") => void;
  /** Back to the slides open now; only when there are some. */
  onCancel?: () => void;
  /** Opens the agent's chat beside the slides (a demo): only where it's on. */
  onChat?: () => void;
}) {
  const ids = useId();
  const [key, setKey] = useState<StructureKey>("seminar");
  const structure = structureOf(key);
  const [topic, setTopic] = useState("");
  const [course, setCourse] = useState("");
  // Follows the structure's length until the student sets it.
  const [count, setCount] = useState<number | null>(null);
  const slides = count ?? structure.slides.length;
  const [density, setDensity] = useState<Density>("standard");
  const [showPrompt, setShowPrompt] = useState(false);
  const [reply, setReply] = useState("");

  const prompt = useMemo(
    () => slidesPrompt({ topic, course, slides, density, structure }),
    [topic, course, slides, density, structure],
  );
  const found = useMemo(() => (reply.trim() ? slidesFromReply(reply, current, course) : []), [reply, current, course]);
  const askTopic = topic.trim() ? "" : " Tell it your topic.";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-14">
        <div className="flex flex-wrap items-center gap-3">
          {onCancel ? (
            <Button variant="ghost" size="sm" onClick={onCancel}>
              <ArrowLeft size={14} aria-hidden /> Back to your slides
            </Button>
          ) : null}
          <p className="flex flex-wrap gap-1.5">
            <Badge>PowerPoint and PDF</Badge>
            <Badge>No sign-up</Badge>
            <Badge>Saves in this browser</Badge>
          </p>
        </div>

        <div className="relative mt-4 border border-line bg-surface p-5 sm:p-7">
          <Corners />
          <h2 className="text-xl font-medium tracking-[-0.015em] text-ink sm:text-2xl">
            Start a presentation <span className="font-normal text-ink-muted">(slide banauna jhyau lagyo?)</span>
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Pick where it starts from. Then fill it in yourself, or let your own AI write the words. The look is a style
            you pick after, so the slides don&apos;t come out looking AI-made.
          </p>

          <div className="mt-7">
            <Tiles<StructureKey>
              name="slides-structure"
              label="Start from"
              question="Kaha bata suru garne?"
              options={structureTiles}
              value={key}
              onChange={(next) => {
                setKey(next);
                setCount(null);
              }}
              className="sm:grid-cols-2 lg:grid-cols-3"
            />
          </div>

          <div className="mt-8 grid gap-6 border-t border-line pt-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section aria-labelledby={`${ids}-self`} className="grid content-start gap-3">
              <h3 id={`${ids}-self`} className="text-[15px] font-medium text-ink">
                Fill it in yourself
              </h3>
              <p className="text-sm leading-relaxed text-ink-soft">
                {structure.slides.length} slides with their titles in place: type the rest on each slide.
              </p>
              <div>
                <Button onClick={() => onStart(structureSlides(structure), "structure")}>
                  Start with these slides <ArrowRight size={14} aria-hidden />
                </Button>
              </div>
              {onChat ? (
                <div className="mt-4 grid gap-2 border-t border-line pt-5">
                  <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink">
                    Chat with the agent <Badge mono>demo</Badge>
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-soft">
                    Ask it for a seminar and watch the slides land one by one, in your style.
                  </p>
                  <div>
                    <Button variant="secondary" onClick={onChat}>
                      <Sparkle size={14} aria-hidden /> Open the agent
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>

            <section
              aria-labelledby={`${ids}-ai`}
              className="grid content-start gap-5 lg:border-l lg:border-line lg:pl-6"
            >
              <div>
                <h3 id={`${ids}-ai`} className="text-[15px] font-medium text-ink">
                  Write it with your AI
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  Copy a prompt into ChatGPT, Claude or Gemini, then paste its reply below. The prompt has no names in
                  it: you add who presents on the title slide.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Topic" htmlFor={`${ids}-topic`} hint="Or tell the AI after pasting.">
                  <Input id={`${ids}-topic`} value={topic} maxLength={300} onChange={(e) => setTopic(e.target.value)} />
                </Field>
                <Field
                  label="Course or occasion"
                  htmlFor={`${ids}-course`}
                  hint="e.g. Software Engineering, BCA 4th sem."
                >
                  <Input
                    id={`${ids}-course`}
                    value={course}
                    maxLength={200}
                    onChange={(e) => setCourse(e.target.value)}
                  />
                </Field>
                <Field
                  label="How many slides"
                  htmlFor={`${ids}-count`}
                  hint={`${slideCount.min} to ${slideCount.max}.`}
                >
                  <Input
                    id={`${ids}-count`}
                    type="number"
                    inputMode="numeric"
                    min={slideCount.min}
                    max={slideCount.max}
                    value={slides}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (Number.isFinite(value)) setCount(Math.min(slideCount.max, Math.max(0, Math.round(value))));
                    }}
                    onBlur={() => setCount(Math.min(slideCount.max, Math.max(slideCount.min, slides)))}
                  />
                </Field>
                <ChoiceGroup<Density>
                  name="slides-density"
                  legend="How much on each slide"
                  size="sm"
                  value={density}
                  onChange={setDensity}
                  options={densities.map(({ value, label }) => ({ value, label }))}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {providers.map(({ name, href, prefill, Logo }) => {
                  const prefilled = prefilledHref(prefill, prompt);
                  return (
                    <a
                      key={name}
                      href={prefilled ?? href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        void copy(
                          prompt,
                          prefilled
                            ? `It's in ${name}'s box (if not, paste it).${askTopic} Then paste its reply here.`
                            : `Paste it into ${name}.${askTopic} Then paste its reply here.`,
                        )
                      }
                      className="inline-flex h-8 items-center gap-2 border border-line-strong bg-paper px-3 text-xs text-ink transition-colors hover:border-ink/40"
                    >
                      <Logo size={14} className="shrink-0" /> {name}
                      <ArrowSquareOut size={11} aria-hidden className="text-ink-muted" />
                    </a>
                  );
                })}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void copy(prompt, `Paste it into your AI.${askTopic} Then paste its reply here.`)}
                >
                  <Copy size={14} aria-hidden /> Copy prompt
                </Button>
                <button
                  type="button"
                  onClick={() => setShowPrompt((shown) => !shown)}
                  aria-expanded={showPrompt}
                  className="text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
                >
                  {showPrompt ? "Hide the prompt" : "Show the prompt"}
                </button>
              </div>
              {showPrompt ? (
                <pre
                  aria-label="The prompt"
                  className="max-h-72 overflow-auto border border-line bg-paper p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-soft"
                >
                  {prompt}
                </pre>
              ) : null}

              <Field
                label="Paste its reply here"
                htmlFor={`${ids}-reply`}
                hint={
                  reply.trim()
                    ? found.length > 0
                      ? `${found.length} ${found.length === 1 ? "slide" : "slides"} found.`
                      : "No slides in that yet: paste the code block the AI wrote, with its @@ lines."
                    : "The whole reply is fine: only its slides are read."
                }
              >
                <Textarea
                  id={`${ids}-reply`}
                  value={reply}
                  rows={5}
                  onChange={(e) => setReply(e.target.value)}
                  className={cn("font-mono text-xs")}
                />
              </Field>
              <div>
                <Button onClick={() => onStart(found, "reply")} disabled={found.length === 0}>
                  Use these slides <ArrowRight size={14} aria-hidden />
                </Button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
