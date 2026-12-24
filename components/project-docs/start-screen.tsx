"use client";

import { ArrowRight, Check, FolderOpen } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";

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
  type UniversityKey,
  universities,
  wordingOf,
} from "@/lib/project-docs/universities";
import { cn } from "@/lib/utils";

import { sameProgramme } from "./format-picker";

/*
 * The writer's start screen: four questions as tiles (university, program, what you're writing, where it starts
 * from) beside a small cover that redraws as you pick, so you see the document you'll get before you start.
 * Native radios under the tiles (arrow keys move within a question); each question's group keeps a plain name for
 * screen readers ("University", "Program", …) while its heading is the playful one.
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
  // Only formats that have this kind: the internship report is Pokhara BCA's for now.
  const university = formatFor(picked, kind);
  const formatGroups = formatGroupsFor(kind);
  const format = universities[university];
  // The outline picked, or the format's first when it has no such outline (after switching universities).
  const outlines = outlineChoices(university, kind);
  const outline = outlines.some((choice) => choice.value === key) ? key : outlines[0].value;
  const group = formatGroups.find((item) => item.name === format.name) ?? formatGroups[0];
  const heading = headings[kind];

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

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-14">
      <p className="flex flex-wrap gap-1.5">
        <Badge>PDF and Word</Badge>
        <Badge>No sign-up</Badge>
        <Badge>Your draft stays in this browser</Badge>
      </p>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="relative border border-line bg-surface p-5 sm:p-7">
          <Corners />
          <h2 className="text-xl font-medium tracking-[-0.015em] text-ink sm:text-2xl">
            {heading.title} <span className="font-normal text-ink-muted">{heading.aside}</span>
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
            Pick four things and start writing. The cover, the{" "}
            {kind === "internship" ? "recommendation pages" : "approval pages"}, the contents and the captions sort
            themselves out.
          </p>
          {carriesFrom ? (
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {carriesFrom === kind
                ? `The cover details (college, students, supervisor) carry over from your last ${kindNames[kind]}.`
                : `The cover details (college, students, supervisor, title) carry over from the ${kindNames[carriesFrom]}.`}
            </p>
          ) : null}

          <CoverPreview university={university} kind={kind} compact className="mt-5 lg:hidden" />

          <div className="mt-7 grid gap-7">
            <Tiles<string>
              name="start-university"
              label="University"
              question="Kun university?"
              options={universityTiles}
              value={format.name}
              onChange={(name) => setUniversity(sameProgramme(university, name, kind))}
              className="sm:grid-cols-2"
            />
            <Tiles<UniversityKey>
              name="start-program"
              label="Program"
              question="Kun program?"
              options={programTiles}
              value={university}
              onChange={setUniversity}
              className="sm:grid-cols-2"
            />
            <Tiles<DocKind>
              name="start-kind"
              label="What are you writing?"
              question="K lekhne?"
              options={kindTiles}
              value={kind}
              onChange={onKind}
              className="sm:grid-cols-2"
            />
            <Tiles<OutlineKey>
              key={kind}
              name="start-outline"
              label="Start from"
              question="Kaha bata suru garne?"
              options={outlines}
              value={outline}
              onChange={setKey}
              className="sm:grid-cols-2"
            />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-5">
            <Button onClick={() => onStart(outline, university)}>
              Start writing <ArrowRight size={14} aria-hidden />
            </Button>
            <Button variant="ghost" onClick={onOpen}>
              <FolderOpen size={14} aria-hidden /> Open a draft file
            </Button>
          </div>
        </div>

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
  question,
  options,
  value,
  onChange,
  className,
}: {
  name: string;
  label: string;
  question: string;
  options: Tile<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
}) {
  return (
    <fieldset aria-label={label} className="min-w-0">
      <legend className="mb-2.5 text-[15px] font-medium text-ink">{question}</legend>
      <div className={cn("grid gap-2", className)}>
        {options.map((option) => (
          <label
            key={option.value}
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
