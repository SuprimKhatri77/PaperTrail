"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { termLabel, termNumbers, termSlug } from "@/lib/catalog/terms";
import type { TermSystem } from "@/lib/db/schema";
import { createSubject, updateSubject } from "./actions";

type Subject = {
  id: string;
  name: string;
  slug: string;
  code: string | null;
  description: string | null;
  term: number | null;
};

export type SubjectParent =
  | {
      kind: "program";
      programId: string;
      /** "/u/<university>/<program>/" */
      urlPrefix: string;
      termSystem: TermSystem;
      termCount: number;
      /** Term preselected on a new subject. */
      defaultTerm?: number;
    }
  | { kind: "class"; classId: string; urlPrefix: string };

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "");
  return {
    name: text("name"),
    slug: text("slug"),
    code: text("code"),
    description: text("description"),
    term: text("term"),
  };
}

export function SubjectForm({ parent, subject }: { parent: SubjectParent; subject?: Subject }) {
  const router = useRouter();
  const [term, setTerm] = useState(String(subject?.term ?? (parent.kind === "program" ? (parent.defaultTerm ?? 1) : "")));

  const create = useActionMutation(createSubject, {
    onSuccess: ({ id }) => {
      toast.success("Subject added");
      router.push(`/admin/subjects/${id}`);
    },
  });
  const update = useActionMutation(updateSubject, {
    onSuccess: () => {
      toast.success("Changes saved");
      router.refresh();
    },
  });
  const mutation = subject ? update : create;
  const error = mutation.error;

  const urlPrefix =
    parent.kind === "program" ? `${parent.urlPrefix}${termSlug(parent.termSystem, Number(term) || 1)}/` : parent.urlPrefix;

  return (
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const { term: termValue, ...values } = readForm(event.currentTarget);
        const input =
          parent.kind === "program"
            ? { parent: "program" as const, programId: parent.programId, term: termValue, ...values }
            : { parent: "class" as const, classId: parent.classId, ...values };
        if (subject) update.mutate({ id: subject.id, ...input });
        else create.mutate(input);
      }}
    >
      {error && !Object.keys(error.fieldErrors).length ? <Alert>{error.message}</Alert> : null}
      <NameAndSlugFields
        defaultName={subject?.name}
        defaultSlug={subject?.slug}
        urlPrefix={urlPrefix}
        errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Code" htmlFor="code" hint="e.g. CMP 214" error={fieldError(error, "code")}>
          <Input id="code" name="code" defaultValue={subject?.code ?? ""} maxLength={32} />
        </Field>
        {parent.kind === "program" ? (
          <Field label={parent.termSystem === "semester" ? "Semester" : "Year"} htmlFor="term" error={fieldError(error, "term")}>
            <Select id="term" name="term" value={term} onChange={(event) => setTerm(event.target.value)}>
              {termNumbers(parent.termCount).map((number) => (
                <option key={number} value={number}>
                  {termLabel(parent.termSystem, number)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
      <Field label="Description" htmlFor="description" hint="Optional. Shown on the subject page.">
        <Textarea id="description" name="description" defaultValue={subject?.description ?? ""} maxLength={2000} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={mutation.isPending}>
          {subject ? "Save changes" : "Add subject"}
        </Button>
        {subject ? null : (
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
