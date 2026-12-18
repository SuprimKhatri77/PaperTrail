"use client";

import { useState } from "react";

import { FormGroup, type FormValues } from "@/components/admin/form";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { defaultResourceTitle } from "@/lib/catalog/resources";
import { parseYears, yearsText } from "@/lib/catalog/years";

export type ResourceKindValue = "question_paper" | "note" | "syllabus";

export type ResourceDefaults = {
  kind: ResourceKindValue;
  title: string | null;
  year: number | null;
  /** Papers only: the oldest year of a range. */
  yearFrom?: number | null;
  examLabel: string | null;
  unitNumber: number | null;
  unitTitle: string | null;
  description: string | null;
};

const examLabelSuggestions = ["Regular", "Back", "Fall", "Spring", "Model question", "Pre-board"];

/** The title used when the title field is left empty, from what's typed so far. */
export function suggestedTitle(values: FormValues) {
  const kind = (values.kind as ResourceKindValue) || "question_paper";
  const years = kind === "question_paper" ? parseYears(values.year ?? "") : null;
  return defaultResourceTitle({
    kind,
    year: years ? years.year : Number(values.year) || null,
    yearFrom: years?.yearFrom,
    examLabel: values.examLabel,
    unitNumber: kind === "note" && values.scope === "unit" ? Number(values.unitNumber) || null : null,
    unitTitle: kind === "note" && values.scope === "unit" ? values.unitTitle : "",
  });
}

/** The starting values of the fields below, by input name (for AdminForm). */
export function resourceInitialValues(defaults?: Partial<ResourceDefaults>): FormValues {
  const kind = defaults?.kind ?? "question_paper";
  const scope = defaults?.unitNumber ? "unit" : "whole";
  return {
    kind,
    year: defaults?.year
      ? yearsText({ year: defaults.year, yearFrom: defaults.yearFrom })
      : kind === "question_paper"
        ? String(new Date().getFullYear())
        : "",
    title: defaults?.title ?? "",
    description: defaults?.description ?? "",
    ...(kind === "question_paper"
      ? { examLabel: defaults?.examLabel ?? "" }
      : kind === "note"
        ? {
            scope,
            ...(scope === "unit"
              ? { unitNumber: String(defaults?.unitNumber ?? ""), unitTitle: defaults?.unitTitle ?? "" }
              : {}),
          }
        : {}),
  };
}

/**
 * The fields of a paper, note or syllabus, as two field groups: what it is
 * (type, and the exam, unit or year), then the title and description. Inputs are
 * uncontrolled and read from FormData with readResourceFields().
 */
export function ResourceFields({
  defaults,
  errors,
  firstStep,
}: {
  defaults?: Partial<ResourceDefaults>;
  errors: Record<string, string | undefined>;
  /** Numbers the two groups from here (the upload's steps). */
  firstStep?: number;
}) {
  const ids = useFieldIds();
  const [kind, setKind] = useState<ResourceKindValue>(defaults?.kind ?? "question_paper");
  const [scope, setScope] = useState<"whole" | "unit">(defaults?.unitNumber ? "unit" : "whole");
  const [preview, setPreview] = useState({
    year: defaults?.year
      ? yearsText({ year: defaults.year, yearFrom: defaults.yearFrom })
      : String(new Date().getFullYear()),
    // Optional and empty by default, so kept apart from the exam year.
    syllabusYear: defaults?.kind === "syllabus" && defaults.year ? String(defaults.year) : "",
    examLabel: defaults?.examLabel ?? "",
    unitNumber: defaults?.unitNumber ? String(defaults.unitNumber) : "",
    unitTitle: defaults?.unitTitle ?? "",
  });

  const year = { question_paper: preview.year, syllabus: preview.syllabusYear, note: "" }[kind];
  const placeholder = suggestedTitle({ kind, scope, ...preview, year }) || "Title";
  const thisYear = new Date().getFullYear();

  return (
    <>
      <FormGroup
        step={firstStep}
        title="What it is"
        description="A question paper is filed by exam year; a note covers the whole subject or one unit; a syllabus is the course outline."
      >
        <ChoiceGroup
          name="kind"
          legend="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: "question_paper", label: "Question paper", hint: "A past exam, by year" },
            { value: "note", label: "Note", hint: "Whole subject or one unit" },
            { value: "syllabus", label: "Syllabus", hint: "The course outline" },
          ]}
          className="sm:col-span-6"
        />

        {kind === "question_paper" ? (
          <>
            <Field
              label="Exam year"
              htmlFor={ids("year")}
              hint="Or a range, e.g. 2022-2024"
              error={errors.year}
              className="sm:col-span-2 sm:col-start-1"
            >
              <Input
                id={ids("year")}
                name="year"
                required
                maxLength={12}
                autoComplete="off"
                defaultValue={preview.year}
                className="font-mono tabular"
                onChange={(event) => setPreview((value) => ({ ...value, year: event.target.value }))}
              />
            </Field>
            <Field
              label="Exam"
              htmlFor={ids("examLabel")}
              hint="Optional, e.g. Fall regular or Back"
              error={errors.examLabel}
              className="sm:col-span-4"
            >
              <Input
                id={ids("examLabel")}
                name="examLabel"
                list={ids("exam-label-suggestions")}
                maxLength={80}
                defaultValue={preview.examLabel}
                onChange={(event) => setPreview((value) => ({ ...value, examLabel: event.target.value }))}
              />
              <datalist id={ids("exam-label-suggestions")}>
                {examLabelSuggestions.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            </Field>
          </>
        ) : kind === "syllabus" ? (
          <Field
            label="Year"
            htmlFor={ids("year")}
            hint="Optional, the year it took effect"
            error={errors.year}
            className="sm:col-span-2 sm:col-start-1"
          >
            <Input
              id={ids("year")}
              name="year"
              type="number"
              inputMode="numeric"
              min={1950}
              max={thisYear + 1}
              defaultValue={preview.syllabusYear}
              className="font-mono tabular"
              onChange={(event) => setPreview((value) => ({ ...value, syllabusYear: event.target.value }))}
            />
          </Field>
        ) : (
          <>
            <ChoiceGroup
              name="scope"
              legend="Covers"
              size="sm"
              value={scope}
              onChange={setScope}
              options={[
                { value: "whole", label: "Whole subject" },
                { value: "unit", label: "One unit" },
              ]}
              className="sm:col-span-4 sm:col-start-1"
            />
            <Field
              label="Year"
              htmlFor={ids("year")}
              hint="Optional, when written"
              error={errors.year}
              className="sm:col-span-2 sm:self-end"
            >
              <Input
                id={ids("year")}
                name="year"
                type="number"
                inputMode="numeric"
                min={1950}
                max={thisYear + 1}
                defaultValue={defaults?.year ?? ""}
                className="font-mono tabular"
              />
            </Field>
            {scope === "unit" ? (
              <>
                <Field label="Unit" htmlFor={ids("unitNumber")} error={errors.unitNumber} className="sm:col-span-2">
                  <Input
                    id={ids("unitNumber")}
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
                <Field
                  label="Unit title"
                  htmlFor={ids("unitTitle")}
                  hint="Optional"
                  error={errors.unitTitle}
                  className="sm:col-span-4"
                >
                  <Input
                    id={ids("unitTitle")}
                    name="unitTitle"
                    maxLength={160}
                    defaultValue={preview.unitTitle}
                    onChange={(event) => setPreview((value) => ({ ...value, unitTitle: event.target.value }))}
                  />
                </Field>
              </>
            ) : null}
          </>
        )}
      </FormGroup>

      <FormGroup
        step={firstStep ? firstStep + 1 : undefined}
        title="Title and description"
        description="Leave the title empty to use the suggested one."
      >
        <Field
          label="Title"
          htmlFor={ids("title")}
          hint={`Suggested: ${placeholder}`}
          error={errors.title}
          className="sm:col-span-6"
        >
          <Input
            id={ids("title")}
            name="title"
            maxLength={200}
            placeholder={placeholder}
            defaultValue={defaults?.title ?? ""}
          />
        </Field>
        <Field
          label="Description"
          htmlFor={ids("description")}
          hint="Optional"
          error={errors.description}
          className="sm:col-span-6"
        >
          <Textarea
            id={ids("description")}
            name="description"
            maxLength={2000}
            defaultValue={defaults?.description ?? ""}
          />
        </Field>
      </FormGroup>
    </>
  );
}

/** Reads the fields above from a form, shaped for resourceInput. */
export function readResourceFields(form: HTMLFormElement) {
  const data = new FormData(form);
  const values: FormValues = {};
  for (const [key, value] of data) if (typeof value === "string") values[key] = value;
  return resourceInputOf(values);
}

/** The fields above, from form values, shaped for resourceInput. */
export function resourceInputOf(values: FormValues) {
  const text = (key: string) => (values[key] ?? "").trim();
  const number = (key: string) => (text(key) === "" ? null : Number(text(key)));
  const kind = text("kind") as ResourceKindValue;
  const common = { title: text("title"), description: text("description") };

  if (kind === "question_paper") {
    // "2024", or "2022-2024" for a PDF with papers from several years. Empty
    // or unreadable fails the year's check, with its message.
    const years = parseYears(text("year"));
    return {
      kind,
      ...common,
      year: years ? years.year : text("year") === "" ? 0 : Number.NaN,
      yearFrom: years?.yearFrom ?? null,
      examLabel: text("examLabel"),
    };
  }
  if (kind === "syllabus") return { kind, ...common, year: number("year") };
  const isUnit = text("scope") === "unit";
  return {
    kind,
    ...common,
    year: number("year"),
    unitNumber: isUnit ? number("unitNumber") : null,
    unitTitle: isUnit ? text("unitTitle") : "",
  };
}
