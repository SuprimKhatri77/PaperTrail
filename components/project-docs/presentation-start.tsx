"use client";

import { ArrowLeft, ArrowRight, ArrowSquareOut, Check, Copy, PencilSimple } from "@phosphor-icons/react";
import { type FormEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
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
import { useLatest } from "./undo";

/*
 * The Slides tool's start, one question at a time so the student's attention
 * is on the one thing it needs: what they're presenting (a structure, or
 * blank), then how they'll write it. Filling it in themselves opens the deck;
 * with their own AI, it asks the topic, the course and the length, then copies
 * a prompt made from those, opens ChatGPT, Claude or Gemini, and waits on the
 * paste step for the reply, which becomes the slides. The look is the deck's
 * style, picked after (slides-prompt.ts). The answers so far stay in a row at
 * the top; each goes back to its step, as do Back and Esc.
 */

type Step = "structure" | "how" | "topic" | "course" | "length" | "open" | "paste";
type How = "self" | "ai";

const steps: Step[] = ["structure", "how", "topic", "course", "length", "open", "paste"];

const structureList = [blankStructure, ...structures];

/** Copies the prompt and says what to do next; when the browser won't, says where to copy it by hand. */
export async function copySlidesPrompt(text: string, then: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Prompt copied", { description: then, duration: 8000 });
    return true;
  } catch {
    toast.error("Couldn't copy the prompt", { description: "Open Show the prompt and copy it from there." });
    return false;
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
  const [step, setStep] = useState<Step>("structure");
  const [key, setKey] = useState<StructureKey | null>(null);
  const structure = structureOf(key ?? "seminar");
  const [how, setHow] = useState<How | null>(null);
  const [topic, setTopic] = useState("");
  const [course, setCourse] = useState("");
  // Follows the structure's length until the student sets it.
  const [count, setCount] = useState<number | null>(null);
  const slides = count ?? structure.slides.length;
  /** What's in the slide-count box while it's being typed in (it may be empty); settled into `count` on leaving it. */
  const [typedCount, setTypedCount] = useState<string | null>(null);
  /** The typed count, kept to its bounds; an empty or unreadable box keeps the count it had. */
  const settleCount = () => {
    if (typedCount === null) return;
    const value = Math.round(Number(typedCount));
    if (typedCount.trim() && Number.isFinite(value)) {
      setCount(Math.min(slideCount.max, Math.max(slideCount.min, value)));
    }
    setTypedCount(null);
  };
  const [density, setDensity] = useState<Density>("standard");
  const [showPrompt, setShowPrompt] = useState(false);
  const [reply, setReply] = useState("");

  const prompt = useMemo(
    () => slidesPrompt({ topic, course, slides, density, structure }),
    [topic, course, slides, density, structure],
  );
  const found = useMemo(() => (reply.trim() ? slidesFromReply(reply, current, course) : []), [reply, current, course]);
  const askTopic = topic.trim() ? "" : " Tell it your topic.";

  // Each step takes the focus when it shows (not the first, which the page opens on).
  const stepBox = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    const box = stepBox.current;
    const target =
      box?.querySelector<HTMLElement>("[data-autofocus]") ?? box?.querySelector<HTMLElement>("input, textarea, button");
    target?.focus({ preventScroll: true });
    box?.scrollIntoView({ block: "nearest" });
  }, [step]);

  function go(to: Step) {
    moved.current = true;
    setStep(to);
  }

  const at = steps.indexOf(step);
  function back() {
    if (step === "structure") onCancel?.();
    else go(steps[at - 1]);
  }

  // Esc goes back a step (not while a menu or dialog has it).
  const backLatest = useLatest(back);
  const canGoBack = step !== "structure" || onCancel !== undefined;
  useEffect(() => {
    if (!canGoBack) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      event.preventDefault();
      backLatest.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canGoBack, backLatest]);

  function next(event: FormEvent, to: Step) {
    event.preventDefault();
    go(to);
  }

  /** A provider's link was clicked: its tab opens, the prompt is copied, and this tab waits for the reply. */
  function opened(name: string, prefilled: boolean) {
    void copySlidesPrompt(
      prompt,
      prefilled
        ? `It's in ${name}'s box (if not, paste it).${askTopic} Then paste its reply here.`
        : `Paste it into ${name}.${askTopic} Then paste its reply here.`,
    );
    go("paste");
  }

  // The answers so far, each back to its step.
  const answers: { step: Step; label: string; value: string }[] = [];
  if (key && at > 0) answers.push({ step: "structure", label: "Presenting", value: structure.name });
  if (how === "ai" && at > 1) answers.push({ step: "how", label: "Writing", value: "With my AI" });
  if (at > 2) answers.push({ step: "topic", label: "Topic", value: topic.trim() || "You'll tell the AI" });
  if (at > 3 && course.trim()) answers.push({ step: "course", label: "Course", value: course.trim() });
  if (at > 4)
    answers.push({
      step: "length",
      label: "Length",
      value: `${slides} slides, ${densities.find((each) => each.value === density)?.label.toLowerCase()}`,
    });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-14">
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

        <div className="relative mt-4 border border-line bg-surface p-5 sm:p-8">
          <Corners />
          <p className="font-mono text-[11px] tracking-wide text-ink-muted">
            Start a presentation (slide banauna jhyau lagyo?)
          </p>

          {answers.length > 0 ? (
            <ol aria-label="Your answers" className="mt-4 flex flex-wrap gap-1.5">
              {answers.map((answer) => (
                <li key={answer.step} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => go(answer.step)}
                    aria-label={`Change ${answer.label.toLowerCase()}: ${answer.value}`}
                    className="group inline-flex h-7 max-w-64 items-center gap-1.5 border border-line px-2.5 text-xs text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                  >
                    <span className="shrink-0 text-ink-muted">{answer.label}</span>
                    <span className="truncate text-ink">{answer.value}</span>
                    <PencilSimple
                      size={11}
                      aria-hidden
                      className="shrink-0 text-ink-faint transition-colors group-hover:text-ink"
                    />
                  </button>
                </li>
              ))}
            </ol>
          ) : null}

          <div
            ref={stepBox}
            key={step}
            className="mt-6 animate-[rise_260ms_var(--ease-out)] scroll-mt-4 motion-reduce:animate-none"
          >
            {step === "structure" ? (
              <Question
                id={`${ids}-q`}
                title="What are you presenting?"
                lede="Pick one and its slides start with their titles in place. The look is a style you pick after, so the slides don't come out looking AI-made."
              >
                <Choices<StructureKey>
                  labelledBy={`${ids}-q`}
                  chosen={key}
                  options={structureList.map((each) => ({
                    value: each.key,
                    label: each.name,
                    hint: each.hint,
                    meta: `${each.slides.length} slides`,
                  }))}
                  onChoose={(value) => {
                    if (value !== key) setCount(null);
                    setKey(value);
                    go("how");
                  }}
                  className="sm:grid-cols-2"
                />
              </Question>
            ) : null}

            {step === "how" ? (
              <Question
                id={`${ids}-q`}
                title="How do you want to write it?"
                lede={`${structure.name}, ${structure.slides.length} slides.`}
              >
                <Choices<How | "agent">
                  labelledBy={`${ids}-q`}
                  chosen={how}
                  options={[
                    {
                      value: "self",
                      label: "Fill it in myself",
                      hint: "The slides open with their titles in place: type the rest on each one.",
                    },
                    {
                      value: "ai",
                      label: "Write it with my AI",
                      hint: "Copy a prompt into ChatGPT, Claude or Gemini, then paste its reply here.",
                    },
                    ...(onChat
                      ? [
                          {
                            value: "agent" as const,
                            label: "Chat with the agent",
                            hint: "Ask it for a seminar and watch the slides land one by one.",
                            badge: "demo",
                            wide: true,
                          },
                        ]
                      : []),
                  ]}
                  onChoose={(value) => {
                    if (value === "agent") onChat?.();
                    else if (value === "self") onStart(structureSlides(structure), "structure");
                    else {
                      setHow(value);
                      go("topic");
                    }
                  }}
                  className="sm:grid-cols-2"
                />
                <Footer onBack={back} />
              </Question>
            ) : null}

            {step === "topic" ? (
              <form onSubmit={(event) => next(event, "course")}>
                <Question
                  id={`${ids}-q`}
                  title="What's it about?"
                  lede="The AI writes the words for this topic. You can leave it empty and tell the AI yourself."
                >
                  <Field label="Topic" htmlFor={`${ids}-topic`} hint="e.g. Solar micro-grids in rural Nepal">
                    <Input
                      id={`${ids}-topic`}
                      data-autofocus
                      value={topic}
                      maxLength={300}
                      onChange={(event) => setTopic(event.target.value)}
                    />
                  </Field>
                  <Footer onBack={back} next={topic.trim() ? "Next" : "Skip"} />
                </Question>
              </form>
            ) : null}

            {step === "course" ? (
              <form onSubmit={(event) => next(event, "length")}>
                <Question
                  id={`${ids}-q`}
                  title="Which class is it for?"
                  lede="It goes above the title on the first slide. You can leave it empty."
                >
                  <Field
                    label="Course or occasion"
                    htmlFor={`${ids}-course`}
                    hint="e.g. Software Engineering, BCA 4th semester"
                  >
                    <Input
                      id={`${ids}-course`}
                      data-autofocus
                      value={course}
                      maxLength={200}
                      onChange={(event) => setCourse(event.target.value)}
                    />
                  </Field>
                  <Footer onBack={back} next={course.trim() ? "Next" : "Skip"} />
                </Question>
              </form>
            ) : null}

            {step === "length" ? (
              <form onSubmit={(event) => next(event, "open")}>
                <Question
                  id={`${ids}-q`}
                  title="How long should it be?"
                  lede={`${structure.name} has ${structure.slides.length} slides. The AI merges or splits them to fit.`}
                >
                  <div className="grid gap-6 sm:grid-cols-2">
                    <Field
                      label="How many slides"
                      htmlFor={`${ids}-count`}
                      hint={`${slideCount.min} to ${slideCount.max}.`}
                    >
                      <Input
                        id={`${ids}-count`}
                        data-autofocus
                        type="number"
                        inputMode="numeric"
                        min={slideCount.min}
                        max={slideCount.max}
                        value={typedCount ?? slides}
                        onChange={(event) => setTypedCount(event.target.value)}
                        onBlur={settleCount}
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
                  <Footer
                    onBack={back}
                    next="Next"
                    // The count's own bounds, as Enter skips its blur.
                    onNext={settleCount}
                  />
                </Question>
              </form>
            ) : null}

            {step === "open" ? (
              <Question
                id={`${ids}-q`}
                title="Copy the prompt and open your AI"
                lede="One click copies it and opens the AI in a new tab; this page waits here for its reply. The prompt has no names in it: you add who presents on the title slide."
              >
                <div className="grid gap-2 sm:grid-cols-3">
                  {providers.map(({ name, href, prefill, site, Logo }, index) => {
                    const prefilled = prefilledHref(prefill, prompt);
                    return (
                      <a
                        key={name}
                        href={prefilled ?? href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-autofocus={index === 0 ? "" : undefined}
                        onClick={() => opened(name, prefilled !== null)}
                        className="group flex min-w-0 items-center gap-3 border border-line bg-paper p-3.5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink/40 focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:outline-none motion-reduce:hover:translate-y-0"
                      >
                        <Logo size={20} className="shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-ink">{name}</span>
                          <span className="block truncate text-xs text-ink-muted">{site}</span>
                        </span>
                        <ArrowSquareOut size={13} aria-hidden className="shrink-0 text-ink-muted" />
                      </a>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      if (
                        await copySlidesPrompt(prompt, `Paste it into your AI.${askTopic} Then paste its reply here.`)
                      )
                        go("paste");
                    }}
                  >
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
                  <button
                    type="button"
                    onClick={() => go("paste")}
                    className="text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
                  >
                    I have its reply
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
                <Footer onBack={back} />
              </Question>
            ) : null}

            {step === "paste" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (found.length > 0) onStart(found, "reply");
                }}
              >
                <Question
                  id={`${ids}-q`}
                  title="Paste what it wrote"
                  lede="The whole reply is fine: only its slides are read."
                >
                  <Field
                    label="Paste its reply here"
                    htmlFor={`${ids}-reply`}
                    hint={
                      reply.trim()
                        ? found.length > 0
                          ? `${found.length} ${found.length === 1 ? "slide" : "slides"} found.`
                          : "No slides in that yet: paste the code block the AI wrote, with its @@ lines."
                        : undefined
                    }
                  >
                    <Textarea
                      id={`${ids}-reply`}
                      data-autofocus
                      value={reply}
                      rows={7}
                      onChange={(event) => setReply(event.target.value)}
                      className="font-mono text-xs"
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => go("open")}
                    className="w-fit text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
                  >
                    Copy the prompt again
                  </button>
                  <Footer onBack={back} next="Use these slides" disabled={found.length === 0} />
                </Question>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One step's question, big, with what it's for under it. */
function Question({ id, title, lede, children }: { id: string; title: string; lede: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-6">
      <div>
        <h2 id={id} className="text-2xl font-medium tracking-[-0.02em] text-ink sm:text-[28px]">
          {title}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">{lede}</p>
      </div>
      {children}
    </section>
  );
}

/** Back, and the step's way on (a submit, so Enter goes on too). */
function Footer({
  onBack,
  next,
  onNext,
  disabled,
}: {
  onBack: () => void;
  next?: string;
  onNext?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
      <Button type="button" variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft size={14} aria-hidden /> Back
      </Button>
      {next ? (
        <Button type="submit" disabled={disabled} onClick={onNext}>
          {next} <ArrowRight size={14} aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}

/** Large choices that move on when picked: buttons, so arrow keys don't pick one (as a radio group's would). */
function Choices<Value extends string>({
  labelledBy,
  options,
  chosen,
  onChoose,
  className,
}: {
  labelledBy: string;
  /** `wide`: across the whole row, under the others. */
  options: { value: Value; label: string; hint: string; meta?: string; badge?: string; wide?: boolean }[];
  chosen: Value | null;
  onChoose: (value: Value) => void;
  className?: string;
}) {
  return (
    <ul aria-labelledby={labelledBy} className={cn("grid gap-2", className)}>
      {options.map((option, index) => {
        const picked = option.value === chosen;
        return (
          <li key={option.value} className={cn("flex min-w-0", option.wide && "sm:col-span-2")}>
            <button
              type="button"
              data-autofocus={picked || (chosen === null && index === 0) ? "" : undefined}
              aria-pressed={picked}
              onClick={() => onChoose(option.value)}
              className={cn(
                "group relative flex w-full min-w-0 flex-col items-start gap-1 border bg-surface p-4 pr-10 text-left",
                "transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink/40 motion-reduce:hover:translate-y-0",
                "focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:outline-none",
                picked ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium text-ink">
                {option.label}
                {option.badge ? <Badge mono>{option.badge}</Badge> : null}
              </span>
              <span className="text-[12.5px] leading-snug text-ink-muted">
                {option.hint}
                {option.meta ? <span className="ml-1 font-mono text-[11px]">{option.meta}</span> : null}
              </span>
              <span
                aria-hidden
                className={cn(
                  "absolute top-4 right-4 grid size-4 place-items-center rounded-full border transition-colors",
                  picked ? "border-ink bg-ink" : "border-line-strong bg-paper",
                )}
              >
                {picked ? (
                  <Check size={10} weight="bold" className="text-paper" />
                ) : (
                  <ArrowRight
                    size={9}
                    className="text-ink-muted opacity-0 transition-opacity group-hover:opacity-100"
                  />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
