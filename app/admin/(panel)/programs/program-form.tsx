"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { programLevelLabel, termSystemLabel } from "@/lib/catalog/terms";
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

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "");
  return {
    name: text("name"),
    slug: text("slug"),
    shortName: text("shortName"),
    level: text("level") as ProgramLevel,
    termSystem: text("termSystem") as TermSystem,
    termCount: text("termCount"),
    description: text("description"),
  };
}

const levels = Object.keys(programLevelLabel) as ProgramLevel[];
const termSystems: TermSystem[] = ["semester", "annual"];

export function ProgramForm({
  university,
  program,
}: {
  university: { id: string; slug: string };
  program?: Program;
}) {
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
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const values = readForm(event.currentTarget);
        if (program) update.mutate({ id: program.id, ...values });
        else create.mutate({ universityId: university.id, ...values });
      }}
    >
      {error && !Object.keys(error.fieldErrors).length ? <Alert>{error.message}</Alert> : null}
      <NameAndSlugFields
        defaultName={program?.name}
        defaultSlug={program?.slug}
        urlPrefix={`/u/${university.slug}/`}
        errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Short name" htmlFor="shortName" hint="e.g. BCA" error={fieldError(error, "shortName")}>
          <Input id="shortName" name="shortName" defaultValue={program?.shortName ?? ""} maxLength={32} />
        </Field>
        <Field label="Level" htmlFor="level" error={fieldError(error, "level")}>
          <Select id="level" name="level" defaultValue={program?.level ?? "bachelor"}>
            {levels.map((level) => (
              <option key={level} value={level}>
                {programLevelLabel[level]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Exam system"
          htmlFor="termSystem"
          hint="Semester-wise programs hold exams every six months; yearly programs once a year."
          error={fieldError(error, "termSystem")}
        >
          <Select id="termSystem" name="termSystem" defaultValue={program?.termSystem ?? "semester"}>
            {termSystems.map((system) => (
              <option key={system} value={system}>
                {termSystemLabel(system)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Number of terms" htmlFor="termCount" error={fieldError(error, "termCount")}>
          <Input
            id="termCount"
            name="termCount"
            type="number"
            min={1}
            max={12}
            required
            defaultValue={program?.termCount ?? 8}
            aria-invalid={Boolean(fieldError(error, "termCount")) || undefined}
          />
        </Field>
      </div>
      <Field label="Description" htmlFor="description" hint="Optional. Shown on the program page.">
        <Textarea id="description" name="description" defaultValue={program?.description ?? ""} maxLength={2000} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={mutation.isPending}>
          {program ? "Save changes" : "Add program"}
        </Button>
        {program ? null : (
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
