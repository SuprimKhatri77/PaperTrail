"use client";

import { ArrowLeft, ArrowRight, Check, FolderOpen } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Corners } from "@/components/landing/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { universityLogos } from "@/lib/project-docs/logos";
import { type DocKind, reportLike } from "@/lib/project-docs/model";
import { type OutlineKey, outlineChoices } from "@/lib/project-docs/outlines";
import {
  formatFor,
  formatGroupsFor,
  layoutOf,
  offersKind,
  type UniversityKey,
  universities,
  wordingOf,
} from "@/lib/project-docs/universities";
import { cn } from "@/lib/utils";

import { sameProgramme } from "./format-picker";

/*
 * The writer's start screen, one question at a time (university, program, what you're writing, where it starts
 * from) beside a small cover that redraws with each answer, so you see the document you'll get before you start.
 * A tile clicked moves on to the next question; Next, Back and the answers above the question (each one a link
 * back to it) move by hand, and a question with one answer is skipped. Native radios under the tiles (arrow keys
 * move within a question without moving on); each question's group keeps a plain name for screen readers
 * ("University", "Program", …) while its heading is the playful one.
 */

type Tile<Value extends string> = {
  value: Value;
  label: string;
  hint?: ReactNode;
  image?: string;
};

const kindTiles: Tile<DocKind>[] = [
  {
    value: "proposal",
    label: "Project proposal",
    hint: "Before you build: the one you hand in to get the project approved.",
  },
  {
    value: "report",
    label: "Final project report",
    hint: "After you build: the big one, with its approval pages, testing and results.",
  },
  {
    value: "internship",
    label: "Internship report",
    hint: "After the internship: the organization, what you did week by week and what you learned.",
  },
];

/** The kind's name in a sentence ("carry over from the internship report"). */
const kindNames: Record<DocKind, string> = { proposal: "proposal", report: "report", internship: "internship report" };

const headings: Record<DocKind, { title: string; aside: string }> = {
  proposal: { title: "Start with the proposal", aside: "(tyo wala chai haina hai)" },
  report: { title: "Now the report", aside: "(project sakiyo? babal!)" },
  internship: { title: "The internship report", aside: "(intern sakiyo? sabaas!)" },
};

type Step = "university" | "program" | "kind" | "outline";

const questions: Record<Step, { question: string; plain: string; label: string }> = {
  university: { question: "Kun university?", plain: "Which university is it for?", label: "University" },
  program: { question: "Kun program?", plain: "Your program decides the chapters and the cover.", label: "Program" },
  kind: { question: "K lekhne?", plain: "What are you writing?", label: "What are you writing?" },
  outline: { question: "Kaha bata suru garne?", plain: "The outline your pages start from.", label: "Start from" },
};

/** How long a picked tile shows its tick before the next question slides in. */
const ADVANCE_MS = 260;

export function StartScreen({
  kind,
  university: initialUniversity,
  carriesFrom,
  onKind,
  onStart,
  onOpen,
}: {
  kind: DocKind;
  /** The university picked at first: the other kind's, when it has a draft. */
  university: UniversityKey;
  /** The draft whose cover details this one starts from: the last of this kind, else the other kind's, if any. */
  carriesFrom: DocKind | null;
  onKind: (kind: DocKind) => void;
  onStart: (key: OutlineKey, university: UniversityKey) => void;
  onOpen: () => void;
}) {
  const [key, setKey] = useState<OutlineKey>("guidelines");
  const [picked, setUniversity] = useState(initialUniversity);
  const [at, setAt] = useState<{ step: Step; by: -1 | 0 | 1 }>({ step: "university", by: 0 });
  const advance = useRef<number>(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // Only formats that have this kind: the internship report is Pokhara BCA's for now.
  const university = formatFor(picked, kind);
  const formatGroups = formatGroupsFor(kind);
  const format = universities[university];
  // The outline picked, or the format's first when it has no such outline (after switching universities).
  const outlines = outlineChoices(university, kind);
  const outline = outlines.some((choice) => choice.value === key) ? key : outlines[0].value;
  const group = formatGroups.find((item) => item.name === format.name) ?? formatGroups[0];
  const titles = headings[kind];

  // One question at a time; a question with one answer is skipped (it's still on the cover and in the summary).
  const steps: Step[] = [
    "university",
    ...(group.formats.length > 1 ? (["program"] as const) : []),
    "kind",
    ...(outlines.length > 1 ? (["outline"] as const) : []),
  ];
  const step = steps.includes(at.step) ? at.step : steps[steps.length - 1];
  const position = steps.indexOf(step);
  const last = position === steps.length - 1;

  const go = (to: Step, by: -1 | 1) => {
    window.clearTimeout(advance.current);
    moved.current = true;
    setAt({ step: to, by });
  };
  const next = () => (last ? onStart(outline, university) : go(steps[position + 1], 1));
  const back = () => position > 0 && go(steps[position - 1], -1);
  // A tile clicked (not an arrow key moving within the question) moves on once its tick has shown. Decided when the
  // timer fires, from the steps then: picking the kind can add or drop the outline question.
  const onward = useRef<() => void>(() => undefined);
  useEffect(() => {
    onward.current = () => {
      if (!last) go(steps[position + 1], 1);
    };
  });
  const pickedByClick = () => {
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => onward.current(), ADVANCE_MS);
  };

  // A new question takes focus, so the keyboard and screen readers follow (not on the first paint).
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [at]);
  useEffect(() => () => window.clearTimeout(advance.current), []);

  const universityTiles: Tile<string>[] = formatGroups.map((item) => {
    const logo = universityLogos[universities[item.formats[0]].logo];
    return {
      value: item.name,
      label: item.name,
      hint: item.formats.map((format) => universities[format].programme).join(", "),
      image: logo.url,
    };
  });
  const programTiles: Tile<UniversityKey>[] = group.formats.map((format) => ({
    value: format,
    label: universities[format].programme,
    hint: universities[format].programmeName,
  }));
  // Only the kinds this program has (the internship report is Pokhara BCA's for now).
  const kinds = kindTiles.filter((tile) => offersKind(university, tile.value));

  const answers: { step: Step; text: string }[] = [
    { step: "university", text: format.short },
    { step: "program", text: format.programme },
    { step: "kind", text: kindTiles.find((tile) => tile.value === kind)!.label },
    { step: "outline", text: outlines.find((choice) => choice.value === outline)?.label ?? "" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-14">
      <p className="flex flex-wrap gap-1.5">
        <Badge>PDF and Word</Badge>
        <Badge>No sign-up</Badge>
        <Badge>Your draft stays in this browser</Badge>
      </p>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <form
          className="relative flex min-h-[30rem] flex-col border border-line bg-surface p-5 sm:p-7"
          onSubmit={(event) => {
            event.preventDefault();
            next();
          }}
        >
          <Corners />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm text-ink-soft">
              <span className="font-medium text-ink">{titles.title}</span>{" "}
              <span className="text-ink-muted">{titles.aside}</span>
            </h2>
            <p className="shrink-0 font-mono text-[11.5px] text-ink-muted" aria-hidden>
              {position + 1} / {steps.length}
            </p>
          </div>
          <ol aria-label={`Question ${position + 1} of ${steps.length}`} className="mt-3 flex gap-1">
            {steps.map((item, index) => (
              <li key={item} className="h-0.5 flex-1 overflow-hidden bg-line">
                <span
                  className={cn(
                    "block h-full origin-left bg-ink transition-transform duration-300 ease-out",
                    index <= position ? "scale-x-100" : "scale-x-0",
                  )}
                />
                <span className="sr-only">
                  {questions[item].label}
                  {index < position ? ", answered" : index === position ? ", now" : ""}
                </span>
              </li>
            ))}
          </ol>

          {position > 0 ? (
            <p className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-muted">
              {answers
                .filter((answer) => steps.indexOf(answer.step) > -1 && steps.indexOf(answer.step) < position)
                .map((answer, index) => (
                  <span key={answer.step} className="inline-flex items-center gap-1.5">
                    {index > 0 ? <span aria-hidden>·</span> : null}
                    <button
                      type="button"
                      onClick={() => go(answer.step, -1)}
                      className="text-ink-soft underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink/40"
                      aria-label={`${questions[answer.step].label}: ${answer.text}. Change`}
                    >
                      {answer.text}
                    </button>
                  </span>
                ))}
            </p>
          ) : null}

          <div
            key={step}
            className={cn(
              "mt-6 flex-1 animate-[step-in_320ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none",
              at.by === 1 && "[--step-from:24px]",
              at.by === -1 && "[--step-from:-24px]",
            )}
          >
            <h3
              ref={heading}
              tabIndex={-1}
              className="text-2xl font-medium tracking-[-0.02em] text-ink outline-none sm:text-[1.75rem]"
            >
              {questions[step].question}
            </h3>
            <p className="mt-1 text-sm text-ink-soft">{questions[step].plain}</p>

            {step === "university" && carriesFrom ? (
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                {carriesFrom === kind
                  ? `The cover details (college, students, supervisor) carry over from your last ${kindNames[kind]}.`
                  : `The cover details (college, students, supervisor, title) carry over from the ${kindNames[carriesFrom]}.`}
              </p>
            ) : null}

            <div className="mt-6">
              {step === "university" ? (
                <Tiles<string>
                  name="start-university"
                  label={questions.university.label}
                  options={universityTiles}
                  value={format.name}
                  onChange={(name) => setUniversity(sameProgramme(university, name, kind))}
                  onClickPick={pickedByClick}
                  className="sm:grid-cols-2"
                />
              ) : step === "program" ? (
                <Tiles<UniversityKey>
                  name="start-program"
                  label={questions.program.label}
                  options={programTiles}
                  value={university}
                  onChange={setUniversity}
                  onClickPick={pickedByClick}
                  className="sm:grid-cols-2"
                />
              ) : step === "kind" ? (
                <Tiles<DocKind>
                  name="start-kind"
                  label={questions.kind.label}
                  options={kinds}
                  value={kind}
                  onChange={onKind}
                  onClickPick={pickedByClick}
                  className="sm:grid-cols-2"
                />
              ) : (
                <Tiles<OutlineKey>
                  key={kind}
                  name="start-outline"
                  label={questions.outline.label}
                  options={outlines}
                  value={outline}
                  onChange={setKey}
                  onClickPick={pickedByClick}
                  className="sm:grid-cols-2"
                />
              )}
            </div>
            {/* Under the answers on a phone, so the tiles come right after the question. */}
            <CoverPreview university={university} kind={kind} compact className="mt-5 lg:hidden" />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-5">
            {position > 0 ? (
              <Button type="button" variant="ghost" onClick={back}>
                <ArrowLeft size={14} aria-hidden /> Back
              </Button>
            ) : null}
            <Button type="submit">
              {last ? "Start writing" : "Next"} <ArrowRight size={14} aria-hidden />
            </Button>
            <Button type="button" variant="ghost" onClick={onOpen} className="ml-auto">
              <FolderOpen size={14} aria-hidden /> Open a draft file
            </Button>
          </div>
        </form>

        <aside aria-label="Cover preview" className="sticky top-6 hidden lg:block">
          <CoverPreview university={university} kind={kind} />
        </aside>
      </div>
    </div>
  );
}

/** One question: a fieldset of radio tiles, its heading the question, its accessible name the plain `label`. */
function Tiles<Value extends string>({
  name,
  label,
  options,
  value,
  onChange,
  onClickPick,
  className,
}: {
  name: string;
  label: string;
  options: Tile<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  /** A tile picked with a click or tap (not with the arrow keys, which only move within the question). */
  onClickPick?: () => void;
  className?: string;
}) {
  return (
    <fieldset aria-label={label} className="min-w-0">
      <div className={cn("grid gap-2", className)}>
        {options.map((option) => (
          <label
            key={option.value}
            onClick={(event) => {
              // detail is 0 for the click a key press or the label's own forwarding makes: only real clicks count.
              if (event.detail > 0) onClickPick?.();
            }}
            className={cn(
              "group/tile relative flex min-w-0 cursor-pointer items-start gap-3 border border-line bg-surface p-3.5 pr-10",
              "transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink/40",
              "has-checked:border-ink has-checked:shadow-[inset_0_0_0_1px_var(--color-ink)] has-focus-visible:ring-2 has-focus-visible:ring-ink/30",
              "motion-reduce:hover:translate-y-0",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.image ? (
              <span className="grid size-10 shrink-0 place-items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small static emblem */}
                <img src={option.image} alt="" className="max-h-10 max-w-10 object-contain" />
              </span>
            ) : null}
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">{option.label}</span>
              {option.hint ? (
                <span className="mt-1 block text-[12.5px] leading-snug text-ink-muted">{option.hint}</span>
              ) : null}
            </span>
            <span
              aria-hidden
              className="absolute top-3.5 right-3.5 grid size-4 place-items-center rounded-full border border-line-strong bg-paper transition-colors group-has-checked/tile:border-ink group-has-checked/tile:bg-ink"
            >
              <Check
                size={10}
                weight="bold"
                className="text-paper opacity-0 transition-opacity group-has-checked/tile:opacity-100"
              />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A small sketch of the cover the picks give: the emblem, the university, what the document is and for which degree,
 * with grey bars where the student's own details go. `compact` (below lg) shows it small, beside the format's page
 * rules.
 */
function CoverPreview({
  university,
  kind,
  compact = false,
  className,
}: {
  university: UniversityKey;
  kind: DocKind;
  compact?: boolean;
  className?: string;
}) {
  const format = universities[university];
  const wording = wordingOf(university, kind);
  const logo = universityLogos[format.logo];
  const what = wording.documentLabel || (reportLike(kind) ? "A PROJECT REPORT ON" : "A PROJECT PROPOSAL ON");
  const rules = [
    "A4",
    "Times New Roman",
    `${layoutOf(university, kind).leftMargin}″ binding margin`,
    reportLike(kind) ? "front pages i, ii, …" : "numbered headings and captions",
  ];
  // The internship's cover starts with what the intern was and where, the college's logo under it (internshipCover).
  const internshipSheet = (
    <div
      key={`${university}-${kind}`}
      className="flex aspect-[210/297] w-full flex-col items-center gap-2 border border-line bg-paper px-4 py-6 text-center text-ink shadow-float animate-fade"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      <p className="text-[9.5px] leading-snug font-bold">AN INTERNSHIP REPORT AS &quot;ROLE&quot; AT ORGANIZATION</p>
      <span
        aria-hidden
        className="mt-2 flex size-12 items-center justify-center border border-dashed border-line-strong text-[7px] text-ink-muted"
      >
        College logo
      </span>
      <p className="mt-auto text-[8.5px] leading-snug text-ink-soft">
        Submitted to: {format.name}
        <br />
        {format.faculty}
      </p>
      <span aria-hidden className="block h-1.5 w-2/5 bg-line-strong" />
      <p className="mt-auto text-[9px] font-semibold">{what}</p>
      <p className="text-[8px] leading-snug text-ink-soft">
        {wording.fulfillment} {wording.degree}
      </p>
      <span aria-hidden className="mt-auto block h-1.5 w-1/3 bg-line-strong" />
      <span aria-hidden className="block h-1.5 w-1/4 bg-line-strong" />
    </div>
  );
  const sheet =
    kind === "internship" ? (
      internshipSheet
    ) : (
      <div
        key={`${university}-${kind}`}
        className="flex aspect-[210/297] w-full flex-col items-center gap-2 border border-line bg-paper px-4 py-6 text-center text-ink shadow-float animate-fade"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static emblem */}
        <img src={logo.url} alt="" className="h-14 w-auto" />
        <p className="text-[10.5px] font-bold tracking-wide uppercase">{format.name}</p>
        <p className="text-[8.5px] text-ink-soft">{format.faculty}</p>
        <p className="mt-auto text-[9px] font-semibold">{what}</p>
        <span aria-hidden className="block h-2 w-4/5 bg-ink/70" />
        <span aria-hidden className="block h-2 w-3/5 bg-ink/70" />
        <p className="mt-auto text-[8px] leading-snug text-ink-soft">
          {wording.fulfillment} {wording.degree}
        </p>
        <span aria-hidden className="mt-auto block h-1.5 w-1/2 bg-line-strong" />
        <span aria-hidden className="block h-1.5 w-2/5 bg-line-strong" />
      </div>
    );
  if (compact) {
    return (
      <div className={cn("flex items-center gap-4 border border-line bg-paper/60 p-3", className)}>
        {/* The full-size sheet (15rem wide) drawn at a quarter: text that small can't be laid out on its own. */}
        <div aria-hidden className="h-[5.66rem] w-16 shrink-0 overflow-hidden">
          <div className="w-60 origin-top-left scale-[0.2667]">{sheet}</div>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">
            {format.short} · {format.programme} ·{" "}
            {kind === "internship" ? "Internship report" : kind === "report" ? "Report" : "Proposal"}
          </p>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-muted">{rules.join(" · ")}</p>
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      {sheet}
      <p className="mt-3 font-mono text-[11px] leading-relaxed text-ink-muted">{rules.join(" · ")}</p>
      <p className="mt-1 text-xs text-ink-muted">Your title, names and college go in after you start.</p>
    </div>
  );
}
