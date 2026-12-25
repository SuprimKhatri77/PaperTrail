"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, NextSteps, PreviewCard, UrlPreview } from "@/components/admin/form";
import { NameAndSlugFields } from "@/components/admin/slug-field";
import { CheckboxGroup } from "@/components/ui/checkbox-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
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
  streamIds?: string[];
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
      /** Names of the places above it, for the preview: [university, program]. */
      place: string[];
    }
  | { kind: "class"; classId: string; urlPrefix: string; place: string[]; streams: { id: string; name: string }[] };

export function SubjectForm({ parent, subject }: { parent: SubjectParent; subject?: Subject }) {
  const ids = useFieldIds();
  const router = useRouter();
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
  const initialTerm = String(subject?.term ?? (parent.kind === "program" ? (parent.defaultTerm ?? 1) : ""));

  // The program's URL prefix plus the chosen term: /u/tu/bca/semester-3/
  const urlPrefixFor = (term: string) =>
    parent.kind === "program"
      ? `${parent.urlPrefix}${termSlug(parent.termSystem, Number(term) || 1)}/`
      : parent.urlPrefix;

  return (
    <AdminForm
      mode={subject ? "edit" : "create"}
      initial={{
        name: subject?.name ?? "",
        slug: subject?.slug ?? "",
        code: subject?.code ?? "",
        description: subject?.description ?? "",
        ...(parent.kind === "program" ? { term: initialTerm } : {}),
        ...Object.fromEntries((subject?.streamIds ?? []).map((id) => [`stream:${id}`, "on"])),
      }}
      onSubmit={(values) => {
        const fields = { name: values.name, slug: values.slug, code: values.code, description: values.description };
        const input =
          parent.kind === "program"
            ? { parent: "program" as const, programId: parent.programId, term: values.term, ...fields }
            : {
                parent: "class" as const,
                classId: parent.classId,
                ...fields,
                // Only when the class has streams; none ticked means common to all.
                ...(parent.streams.length
                  ? {
                      streamIds: Object.keys(values)
                        .filter((key) => key.startsWith("stream:") && values[key] === "on")
                        .map((key) => key.slice("stream:".length)),
                    }
                  : {}),
              };
        return subject ? update.mutateAsync({ id: subject.id, ...input }) : create.mutateAsync(input);
      }}
      pending={mutation.isPending}
      error={formMessage(error)}
      onDiscard={update.reset}
      submitLabel={subject ? "Save changes" : "Add subject"}
      cancelHref={
        (parent.kind === "program"
          ? `/admin/programs/${parent.programId}`
          : `/admin/classes/${parent.classId}`) as Route
      }
      idleHint="Name and URL name are required."
      aside={(values) => {
        const termName = parent.kind === "program" ? termLabel(parent.termSystem, Number(values.term) || 1) : null;
        return (
          <>
            <AsideSection label="Preview">
              <PreviewCard>
                <p className="flex flex-wrap gap-x-1.5 font-mono text-[11px] text-ink-muted">
                  {[...parent.place, ...(termName ? [termName] : [])].map((part, index) => (
                    <span key={index}>
                      {index ? <span className="mr-1.5 text-ink-faint">/</span> : null}
                      {part}
                    </span>
                  ))}
                </p>
                <p className="mt-2 text-[15px] leading-snug font-medium text-ink">{values.name || "Subject name"}</p>
                {parent.kind === "class" && parent.streams.length ? (
                  <p className="mt-1 text-[12px] text-ink-muted">
                    {parent.streams
                      .filter((stream) => values[`stream:${stream.id}`] === "on")
                      .map((s) => s.name)
                      .join(", ") || "Common to all streams"}
                  </p>
                ) : null}
                {values.code ? <p className="mt-1 font-mono text-[12px] text-ink-soft">{values.code}</p> : null}
                {values.description ? (
                  <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-ink-muted">{values.description}</p>
                ) : null}
                <div className="mt-3 border-t border-line pt-2.5">
                  <UrlPreview prefix={urlPrefixFor(values.term ?? "")} slug={values.slug} />
                </div>
              </PreviewCard>
            </AsideSection>
            {subject ? (
              <AsideSection label="Good to know">
                <p className="text-[13px] leading-relaxed text-ink-soft">
                  The URL name
                  {parent.kind === "program" ? ` and ${parent.termSystem === "annual" ? "year" : "semester"}` : ""} are
                  part of every paper&apos;s link. If you change them, the old links redirect to the new ones.
                </p>
              </AsideSection>
            ) : (
              <AsideSection label="After this">
                <NextSteps
                  steps={[
                    "Upload its past papers, filed by exam year.",
                    "Add notes for the whole subject or one unit.",
                  ]}
                />
              </AsideSection>
            )}
          </>
        );
      }}
    >
      <FormGroup title="Subject" description="As printed on the exam papers.">
        <NameAndSlugFields
          defaultName={subject?.name}
          defaultSlug={subject?.slug}
          errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
          afterName={
            <Field
              label="Code"
              htmlFor={ids("code")}
              hint="Optional, e.g. CMP 214"
              error={fieldError(error, "code")}
              className="sm:col-span-2"
            >
              <Input
                id={ids("code")}
                name="code"
                defaultValue={subject?.code ?? ""}
                maxLength={32}
                className="font-mono"
              />
            </Field>
          }
          afterSlug={
            parent.kind === "program" ? (
              <Field
                label={parent.termSystem === "semester" ? "Semester" : "Year"}
                htmlFor={ids("term")}
                error={fieldError(error, "term")}
                className="sm:col-span-2"
              >
                <Select id={ids("term")} name="term" defaultValue={initialTerm}>
                  {termNumbers(parent.termCount).map((number) => (
                    <option key={number} value={number}>
                      {termLabel(parent.termSystem, number)}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null
          }
        />
      </FormGroup>
      {parent.kind === "class" && parent.streams.length ? (
        <FormGroup title="Streams" description="Which streams study this subject.">
          <div className="grid gap-2 sm:col-span-6">
            <CheckboxGroup
              legend="Studied in"
              options={parent.streams.map((stream) => ({
                name: `stream:${stream.id}`,
                label: stream.name,
                defaultChecked: subject?.streamIds?.includes(stream.id),
              }))}
            />
            {fieldError(error, "streamIds") ? (
              <p className="text-xs text-danger" role="alert">
                {fieldError(error, "streamIds")}
              </p>
            ) : (
              <p className="text-xs text-ink-muted">None ticked: common to all streams (e.g. Compulsory English).</p>
            )}
          </div>
        </FormGroup>
      ) : null}
      <FormGroup title="About" description="Optional. Shown on the subject's page.">
        <Field
          label="Description"
          htmlFor={ids("description")}
          error={fieldError(error, "description")}
          className="sm:col-span-6"
        >
          <Textarea
            id={ids("description")}
            name="description"
            defaultValue={subject?.description ?? ""}
            maxLength={2000}
          />
        </Field>
      </FormGroup>
    </AdminForm>
  );
}
