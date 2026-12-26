"use client";

import { ArrowSquareOut, Copy, MagicWand, X } from "@phosphor-icons/react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Tab, TabPanel, Tabs, TabsList } from "@/components/ui/tabs";
import type { Slide } from "@/lib/project-docs/slides";
import {
  blankStructure,
  type Density,
  deckStructure,
  densities,
  slideCount,
  slidesFromReply,
  slidesPrompt,
  type StructureKey,
  structures,
} from "@/lib/project-docs/slides-prompt";
import { cn } from "@/lib/utils";

import { prefilledHref, providers } from "./agent-menu";
import { copySlidesPrompt } from "./presentation-start";

/*
 * Write with AI inside an open deck: the start screen's copy-a-prompt tier (presentation-start.tsx), beside the
 * slides. The prompt follows the slides open now (their layouts, titles and the start of what they say), or one of
 * the outlines; the topic and the course start as the title slide's. The reply pasted back replaces the slides, or
 * goes in after the open one, with Undo, and the title slide's names stay as they were (slidesFromReply).
 */

type Step = "prompt" | "paste";

const clampCount = (value: number) => Math.min(slideCount.max, Math.max(slideCount.min, Math.round(value)));

export function SlidesWriteAi({
  slides,
  selectedId,
  onSlides,
  onSelect,
  onClose,
  className,
}: {
  slides: Slide[];
  selectedId: string | null;
  onSlides: (change: (slides: Slide[]) => Slide[]) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const ids = useId();
  const [step, setStep] = useState<Step>("prompt");
  const own = useMemo(() => deckStructure(slides), [slides]);
  const titleSlide = slides.find((slide) => slide.layout === "title");
  const [key, setKey] = useState<StructureKey>(own ? "deck" : "seminar");
  const outline =
    key === "deck" && own
      ? own
      : key === "blank"
        ? blankStructure
        : (structures.find((each) => each.key === key) ?? structures[0]);
  // Typed answers; until typed, the title slide's.
  const [typedTopic, setTypedTopic] = useState<string | null>(null);
  const [typedCourse, setTypedCourse] = useState<string | null>(null);
  const topic = typedTopic ?? titleSlide?.title ?? "";
  const course = typedCourse ?? titleSlide?.kicker ?? "";
  // Follows the outline's length until set.
  const [count, setCount] = useState<number | null>(null);
  const [typedCount, setTypedCount] = useState<string | null>(null);
  const slideTotal = count ?? clampCount(outline.slides.length);
  const [density, setDensity] = useState<Density>("standard");
  const [showPrompt, setShowPrompt] = useState(false);
  const [reply, setReply] = useState("");

  const prompt = useMemo(
    () => slidesPrompt({ topic, course, slides: slideTotal, density, structure: outline }),
    [topic, course, slideTotal, density, outline],
  );
  const found = useMemo(() => (reply.trim() ? slidesFromReply(reply, slides, course) : []), [reply, slides, course]);
  const askTopic = topic.trim() ? "" : " Tell it your topic.";

  function settleCount() {
    if (typedCount === null) return;
    const value = Number(typedCount);
    if (typedCount.trim() && Number.isFinite(value)) setCount(clampCount(value));
    setTypedCount(null);
  }

  function copied(name: string | null, prefilled: boolean) {
    void copySlidesPrompt(
      prompt,
      name === null
        ? `Paste it into your AI.${askTopic} Then paste its reply here.`
        : prefilled
          ? `It's in ${name}'s box (if not, paste it).${askTopic} Then paste its reply here.`
          : `Paste it into ${name}.${askTopic} Then paste its reply here.`,
    ).then((ok) => ok && setStep("paste"));
  }

  function use(where: "replace" | "after") {
    if (found.length === 0) return;
    const before = slides;
    const at = slides.findIndex((slide) => slide.id === selectedId);
    // Added after the open slide, a reply's own title slide would be a second one: it's left out.
    const added = where === "after" ? found.filter((slide) => slide.layout !== "title") : found;
    if (added.length === 0) return;
    onSlides((all) =>
      where === "replace" ? added : [...all.slice(0, at < 0 ? all.length : at + 1), ...added, ...all.slice(at + 1)],
    );
    onSelect(added[0].id);
    setReply("");
    const noun = `${added.length} ${added.length === 1 ? "slide" : "slides"}`;
    toast.success(where === "replace" ? `Replaced with the AI's ${noun}` : `Added the AI's ${noun}`, {
      action: { label: "Undo", onClick: () => onSlides(() => before) },
      duration: 10_000,
    });
  }

  return (
    <section aria-label="Write with AI" className={cn("flex min-h-0 min-w-0 flex-col bg-surface", className)}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        <MagicWand size={14} aria-hidden className="text-accent" />
        <h2 className="text-sm font-medium text-ink">Write with AI</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Write with AI"
          className="-mr-2 ml-auto inline-flex h-8 items-center gap-1.5 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={14} aria-hidden /> <span className="hidden sm:inline">Close</span>
        </button>
      </header>
      <Tabs
        value={step}
        onValueChange={(value) => setStep(value as Step)}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        <TabsList aria-label="Steps" className="shrink-0 px-4">
          <Tab value="prompt">1. Copy the prompt</Tab>
          <Tab value="paste">2. Paste the reply</Tab>
        </TabsList>

        <TabPanel value="prompt" className="grid gap-5 p-4">
          <p className="text-xs leading-relaxed text-ink-muted">
            Your own AI (ChatGPT, Claude, Gemini) writes the words; the deck&apos;s style does the look. The prompt has
            no names in it.
          </p>
          <div className="grid gap-2">
            <ChoiceGroup
              name={`${ids}-outline`}
              legend="Follow"
              columns={2}
              value={key}
              onChange={(value) => {
                setKey(value);
                setCount(null);
              }}
              options={[
                ...(own ? [{ value: "deck" as const, label: `My slides (${slides.length})` }] : []),
                ...structures.map((each) => ({ value: each.key, label: each.name })),
                { value: "blank" as const, label: "Just the topic" },
              ]}
            />
            <p className="text-xs text-ink-muted">
              {key === "deck" ? "Your slides' order and titles; it rewrites what they say." : outline.hint}
            </p>
          </div>
          <Field label="Topic" htmlFor={`${ids}-topic`} hint={topic.trim() ? undefined : "Or tell the AI after."}>
            <Input id={`${ids}-topic`} value={topic} maxLength={200} onChange={(e) => setTypedTopic(e.target.value)} />
          </Field>
          <Field label="Course or occasion" htmlFor={`${ids}-course`}>
            <Input
              id={`${ids}-course`}
              value={course}
              maxLength={120}
              placeholder="e.g. Software Engineering, BCA 4th semester"
              onChange={(e) => setTypedCourse(e.target.value)}
            />
          </Field>
          <Field label="Slides" htmlFor={`${ids}-count`} hint={`${slideCount.min} to ${slideCount.max}.`}>
            <Input
              id={`${ids}-count`}
              type="number"
              inputMode="numeric"
              min={slideCount.min}
              max={slideCount.max}
              value={typedCount ?? String(slideTotal)}
              onChange={(e) => setTypedCount(e.target.value)}
              onBlur={settleCount}
              className="w-24"
            />
          </Field>
          <ChoiceGroup
            name={`${ids}-density`}
            legend="Words a slide"
            value={density}
            onChange={setDensity}
            options={densities.map(({ value, label }) => ({ value, label }))}
          />
          <div className="grid gap-2">
            {providers.map(({ name, href, prefill, site, Logo }) => {
              const prefilled = prefilledHref(prefill, prompt);
              return (
                <a
                  key={name}
                  href={prefilled ?? href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => copied(name, prefilled !== null)}
                  className="group flex min-w-0 items-center gap-3 border border-line bg-paper px-3 py-2.5 transition-[border-color] duration-150 hover:border-ink/40 focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:outline-none"
                >
                  <Logo size={18} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">Copy and open {name}</span>
                    <span className="block truncate text-xs text-ink-muted">{site}</span>
                  </span>
                  <ArrowSquareOut size={13} aria-hidden className="shrink-0 text-ink-muted" />
                </a>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="ghost" size="sm" onClick={() => copied(null, false)}>
              <Copy size={14} aria-hidden /> Copy prompt only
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
        </TabPanel>

        <TabPanel value="paste" className="grid gap-4 p-4">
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
              rows={9}
              onChange={(e) => setReply(e.target.value)}
              className="font-mono text-xs"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={found.length === 0} onClick={() => use("replace")}>
              Replace my slides
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!found.some((slide) => slide.layout !== "title")}
              onClick={() => use("after")}
            >
              Add after this slide
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            Either way, Undo brings your slides back. Presented by and Presented to stay as they are.
          </p>
        </TabPanel>
      </Tabs>
    </section>
  );
}
