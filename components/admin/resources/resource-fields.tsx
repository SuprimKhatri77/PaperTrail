"use client";

import { useState } from "react";

import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { defaultResourceTitle } from "@/lib/catalog/resources";
import { cn } from "@/lib/utils";

export type ResourceKindValue = "question_paper" | "note";

export type ResourceDefaults = {
  kind: ResourceKindValue;
  title: string | null;
  year: number | null;
  examLabel: string | null;
  unitNumber: number | null;
  unitTitle: string | null;
  description: string | null;
};

const examLabelSuggestions = ["Regular", "Back", "Fall", "Spring", "Model question", "Pre-board"];

/**
 * Type-specific fields for a paper or note. Inputs are uncontrolled and
 * read from FormData with readResourceFields().
 */
export function ResourceFields({
  defaults,
  errors,
}: {
  defaults?: Partial<ResourceDefaults>;
  errors: Record<string, string | undefined>;
}) {
  const [kind, setKind] = useState<ResourceKindValue>(defaults?.kind ?? "question_paper");
  const [scope, setScope] = useState<"whole" | "unit">(defaults?.unitNumber ? "unit" : "whole");
  const [preview, setPreview] = useState({
    year: defaults?.year ? String(defaults.year) : String(new Date().getFullYear()),
    examLabel: defaults?.examLabel ?? "",
    unitNumber: defaults?.unitNumber ? String(defaults.unitNumber) : "",
    unitTitle: defaults?.unitTitle ?? "",
  });

  const placeholder =
    defaultResourceTitle({
      kind,
      year: Number(preview.year) || null,
      examLabel: preview.examLabel,
      unitNumber: scope === "unit" ? Number(preview.unitNumber) || null : null,
      unitTitle: preview.unitTitle,
    }) || "Title";

  return (
    <div className="grid gap-5">
      <input type="hidden" name="kind" value={kind} />
      <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2 sm:max-w-md">
        {(
          [
            { value: "question_paper", label: "Question paper", hint: "A past exam, by year" },
            { value: "note", label: "Note", hint: "Whole subject or one unit" },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={kind === option.value}
            onClick={() => setKind(option.value)}
            className={cn(
              "rounded-lg border px-3.5 py-3 text-left transition-[border-color,background-color] duration-150",
              kind === option.value
                ? "border-ink bg-surface-raised shadow-sm"
                : "border-line-strong bg-paper hover:border-ink/40",
            )}
          >
            <span className="block text-sm font-medium text-ink">{option.label}</span>
            <span className="mt-0.5 block text-[13px] text-ink-soft">{option.hint}</span>
          </button>
        ))}
      </div>

      {kind === "question_paper" ? (
        <div className="grid gap-5 sm:grid-cols-[140px_1fr]">
          <Field label="Exam year" htmlFor="year" error={errors.year}>
            <Input
              id="year"
              name="year"
              type="number"
              inputMode="numeric"
              min={1950}
              max={new Date().getFullYear() + 1}
              required
              defaultValue={preview.year}
              className="font-mono tabular"
              onChange={(event) => setPreview((value) => ({ ...value, year: event.target.value }))}
            />
          </Field>
          <Field label="Exam" htmlFor="examLabel" hint="Optional, e.g. Fall regular or Back" error={errors.examLabel}>
            <Input
              id="examLabel"
              name="examLabel"
              list="exam-label-suggestions"
              maxLength={80}
              defaultValue={preview.examLabel}
              onChange={(event) => setPreview((value) => ({ ...value, examLabel: event.target.value }))}
            />
            <datalist id="exam-label-suggestions">
              {examLabelSuggestions.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </Field>
        </div>
      ) : (
        <div className="grid gap-4">
          <div role="radiogroup" aria-label="Covers" className="flex gap-5 text-sm">
            {(["whole", "unit"] as const).map((value) => (
              <label key={value} className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="scope"
                  value={value}
                  checked={scope === value}
                  onChange={() => setScope(value)}
                  className="size-4 accent-[var(--ink)]"
                />
                {value === "whole" ? "Whole subject" : "One unit"}
              </label>
            ))}
          </div>
          {scope === "unit" ? (
            <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
              <Field label="Unit" htmlFor="unitNumber" error={errors.unitNumber}>
                <Input
                  id="unitNumber"
                  name="unitNumber"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  required
                  defaultValue={preview.unitNumber}
                  className="font-mono tabular"
                  onChange={(event) => setPreview((value) => ({ ...value, unitNumber: event.target.value }))}
                />
              </Field>
              <Field label="Unit title" htmlFor="unitTitle" hint="Optional" error={errors.unitTitle}>
                <Input
                  id="unitTitle"
                  name="unitTitle"
                  maxLength={160}
                  defaultValue={preview.unitTitle}
                  onChange={(event) => setPreview((value) => ({ ...value, unitTitle: event.target.value }))}
                />
              </Field>
            </div>
          ) : null}
          <Field label="Year" htmlFor="year" hint="Optional, when the notes were written" error={errors.year}>
            <Input
              id="year"
              name="year"
              type="number"
              inputMode="numeric"
              min={1950}
              max={new Date().getFullYear() + 1}
              defaultValue={defaults?.year ?? ""}
              className="max-w-[140px] font-mono tabular"
            />
          </Field>
        </div>
      )}

      <Field label="Title" htmlFor="title" hint="Leave empty to use the suggested title" error={errors.title}>
        <Input id="title" name="title" maxLength={200} placeholder={placeholder} defaultValue={defaults?.title ?? ""} />
      </Field>
      <Field label="Description" htmlFor="description" hint="Optional" error={errors.description}>
        <Textarea id="description" name="description" maxLength={2000} defaultValue={defaults?.description ?? ""} />
      </Field>
    </div>
  );
}

/** Reads the fields above from a form, shaped for resourceInput. */
export function readResourceFields(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "").trim();
  const number = (key: string) => (text(key) === "" ? null : Number(text(key)));
  const kind = text("kind") as ResourceKindValue;
  const common = { title: text("title"), description: text("description") };

  if (kind === "question_paper") {
    return { kind, ...common, year: number("year") ?? 0, examLabel: text("examLabel") };
  }
  const isUnit = text("scope") === "unit";
  return {
    kind,
    ...common,
    year: number("year"),
    unitNumber: isUnit ? number("unitNumber") : null,
    unitTitle: isUnit ? text("unitTitle") : "",
  };
}
