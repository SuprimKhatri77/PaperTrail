"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, NextSteps, PreviewCard, UrlPreview } from "@/components/admin/form";
import { NameAndSlugFields } from "@/components/admin/slug-field";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { programLevelLabel, termLabel, termNumbers } from "@/lib/catalog/terms";
import type { ProgramLevel, TermSystem } from "@/lib/db/schema";
import { createProgram, updateProgram } from "./actions";

type Program = {
  id: string;
  name: string;
  slug: string;
  shortName: string | null;
  level: ProgramLevel;
  termSystem: TermSystem;
  termCount: number;
  description: string | null;
};

const levels = Object.keys(programLevelLabel) as ProgramLevel[];

/** A number of terms the preview can draw, or null while the field holds something else. */
function termCountOf(value: string | undefined) {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 12 ? count : null;
}

export function ProgramForm({
  university,
  program,
}: {
  university: { id: string; slug: string; name: string };
  program?: Program;
}) {
  const ids = useFieldIds();
  const router = useRouter();
  const create = useActionMutation(createProgram, {
    onSuccess: ({ id }) => {
      toast.success("Program added");
      router.push(`/admin/programs/${id}`);
    },
  });
  const update = useActionMutation(updateProgram, {
    onSuccess: () => {
      toast.success("Changes saved");
      // Refresh so the subject list reflects a changed number of terms.
      router.refresh();
    },
  });
  const mutation = program ? update : create;
  const error = mutation.error;

  return (
    <AdminForm
      mode={program ? "edit" : "create"}
      initial={{
        name: program?.name ?? "",
        slug: program?.slug ?? "",
        shortName: program?.shortName ?? "",
        level: program?.level ?? "bachelor",
        termSystem: program?.termSystem ?? "semester",
        termCount: String(program?.termCount ?? 8),
        description: program?.description ?? "",
      }}
      onSubmit={(values) => {
        const input = {
          name: values.name,
          slug: values.slug,
          shortName: values.shortName,
          level: values.level as ProgramLevel,
          termSystem: values.termSystem as TermSystem,
          termCount: values.termCount,
          description: values.description,
        };
        return program
          ? update.mutateAsync({ id: program.id, ...input })
          : create.mutateAsync({ universityId: university.id, ...input });
      }}
      pending={mutation.isPending}
      error={formMessage(error)}
      onDiscard={update.reset}
      submitLabel={program ? "Save changes" : "Add program"}
      cancelHref={`/admin/universities/${university.id}` as Route}
      idleHint="Name and URL name are required."
      aside={(values) => {
        const system = (values.termSystem as TermSystem) || "semester";
        const count = termCountOf(values.termCount);
        return (
          <>
            <AsideSection label="Preview">
              <PreviewCard>
                <p className="font-mono text-[11px] text-ink-muted">
                  {university.name}
                  <span className="mx-1.5 text-ink-faint">/</span>
                  {programLevelLabel[values.level as ProgramLevel] ?? "Program"}
                </p>
                <p className="mt-2 text-[15px] leading-snug font-medium text-ink">
                  {values.shortName || values.name || "Program name"}
                </p>
                {values.shortName && values.name ? (
                  <p className="mt-0.5 text-[13px] text-ink-soft">{values.name}</p>
                ) : null}
                {count ? (
                  <ul className="mt-3 grid grid-cols-3 gap-1">
                    {termNumbers(count).map((term) => (
                      <li
                        key={term}
                        className="truncate border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-ink-soft"
                      >
                        {termLabel(system, term)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-ink-muted">Enter 1 to 12 terms to see them here.</p>
                )}
                <div className="mt-3 border-t border-line pt-2.5">
                  <UrlPreview prefix={`/u/${university.slug}/`} slug={values.slug} />
                </div>
              </PreviewCard>
            </AsideSection>
            {program ? (
              <AsideSection label="Good to know">
                <ul className="grid list-disc gap-2 pl-4 text-[13px] leading-relaxed text-ink-soft marker:text-ink-faint">
                  <li>Lowering the number of terms is refused while later terms still have subjects.</li>
                  <li>Changing the URL name breaks links people have saved.</li>
                </ul>
              </AsideSection>
            ) : (
              <AsideSection label="After this">
                <NextSteps
                  steps={[
                    `Add subjects under each ${system === "annual" ? "year" : "semester"}.`,
                    "Upload past papers and notes to the subjects.",
                  ]}
                />
              </AsideSection>
            )}
          </>
        );
      }}
    >
      <FormGroup title="Program" description={`Offered by ${university.name}.`}>
        <NameAndSlugFields
          defaultName={program?.name}
          defaultSlug={program?.slug}
          errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
          afterName={
            <Field
              label="Short name"
              htmlFor={ids("shortName")}
              hint="e.g. BCA"
              error={fieldError(error, "shortName")}
              className="sm:col-span-2"
            >
              <Input id={ids("shortName")} name="shortName" defaultValue={program?.shortName ?? ""} maxLength={32} />
            </Field>
          }
          afterSlug={
            <Field label="Level" htmlFor={ids("level")} error={fieldError(error, "level")} className="sm:col-span-2">
              <Select id={ids("level")} name="level" defaultValue={program?.level ?? "bachelor"}>
                {levels.map((level) => (
                  <option key={level} value={level}>
                    {programLevelLabel[level]}
                  </option>
                ))}
              </Select>
            </Field>
          }
        />
      </FormGroup>
      <FormGroup title="Exams" description="Decides how subjects are grouped: by semester or by year.">
        <ChoiceGroup
          name="termSystem"
          legend="Exam system"
          defaultValue={program?.termSystem ?? "semester"}
          options={[
            { value: "semester", label: "Semester-wise", hint: "Exams every six months" },
            { value: "annual", label: "Yearly", hint: "One exam a year" },
          ]}
          className="sm:col-span-4"
        />
        <Field
          label="Number of terms"
          htmlFor={ids("termCount")}
          hint="Semesters or years, 1 to 12"
          error={fieldError(error, "termCount")}
          className="sm:col-span-2 sm:self-end"
        >
          <Input
            id={ids("termCount")}
            name="termCount"
            type="number"
            inputMode="numeric"
            min={1}
            max={12}
            required
            defaultValue={program?.termCount ?? 8}
            className="font-mono tabular"
            aria-invalid={Boolean(fieldError(error, "termCount")) || undefined}
          />
        </Field>
      </FormGroup>
      <FormGroup title="About" description="Optional. Shown at the top of the program's page.">
        <Field
          label="Description"
          htmlFor={ids("description")}
          error={fieldError(error, "description")}
          className="sm:col-span-6"
        >
          <Textarea
            id={ids("description")}
            name="description"
            defaultValue={program?.description ?? ""}
            maxLength={2000}
          />
        </Field>
      </FormGroup>
    </AdminForm>
  );
}
