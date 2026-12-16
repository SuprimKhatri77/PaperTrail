"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, NextSteps, PreviewCard, UrlPreview } from "@/components/admin/form";
import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { createSchoolClass, updateSchoolClass } from "./actions";

type SchoolClass = {
  id: string;
  name: string;
  slug: string;
  grade: number;
  description: string | null;
};

export function ClassForm({ schoolClass }: { schoolClass?: SchoolClass }) {
  const ids = useFieldIds();
  const router = useRouter();
  const create = useActionMutation(createSchoolClass, {
    onSuccess: ({ id }) => {
      toast.success("Class added");
      router.push(`/admin/classes/${id}`);
    },
  });
  const update = useActionMutation(updateSchoolClass, {
    onSuccess: () => {
      toast.success("Changes saved");
      router.refresh();
    },
  });
  const mutation = schoolClass ? update : create;
  const error = mutation.error;

  return (
    <AdminForm
      mode={schoolClass ? "edit" : "create"}
      initial={{
        name: schoolClass?.name ?? "",
        slug: schoolClass?.slug ?? "",
        grade: schoolClass ? String(schoolClass.grade) : "",
        description: schoolClass?.description ?? "",
      }}
      onSubmit={(values) => {
        const input = { name: values.name, slug: values.slug, grade: values.grade, description: values.description };
        return schoolClass ? update.mutateAsync({ id: schoolClass.id, ...input }) : create.mutateAsync(input);
      }}
      pending={mutation.isPending}
      error={formMessage(error)}
      onDiscard={update.reset}
      submitLabel={schoolClass ? "Save changes" : "Add class"}
      cancelHref="/admin/classes"
      idleHint="Name, grade and URL name are required."
      aside={(values) => (
        <>
          <AsideSection label="Preview">
            <PreviewCard>
              <p className="font-mono text-[11px] text-ink-muted">
                school class{values.grade ? ` · grade ${values.grade}` : ""}
              </p>
              <p className="mt-2 text-[15px] leading-snug font-medium text-ink">{values.name || "Class name"}</p>
              {values.description ? (
                <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-ink-muted">{values.description}</p>
              ) : null}
              <div className="mt-3 border-t border-line pt-2.5">
                <UrlPreview prefix="/class/" slug={values.slug} />
              </div>
            </PreviewCard>
          </AsideSection>
          {schoolClass ? (
            <AsideSection label="Good to know">
              <p className="text-[13px] leading-relaxed text-ink-soft">
                Each grade can have one class. Changing the URL name breaks links people have saved.
              </p>
            </AsideSection>
          ) : (
            <AsideSection label="After this">
              <NextSteps steps={["Add the class's subjects.", "Upload past papers and notes to them."]} />
            </AsideSection>
          )}
        </>
      )}
    >
      <FormGroup title="Class" description="e.g. Class 10 (SEE).">
        <NameAndSlugFields
          defaultName={schoolClass?.name}
          defaultSlug={schoolClass?.slug}
          errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
          afterName={
            <Field
              label="Grade"
              htmlFor={ids("grade")}
              hint="1 to 12, one class each"
              error={fieldError(error, "grade")}
              className="sm:col-span-2"
            >
              <Input
                id={ids("grade")}
                name="grade"
                type="number"
                inputMode="numeric"
                min={1}
                max={12}
                required
                defaultValue={schoolClass?.grade ?? ""}
                className="font-mono tabular"
                aria-invalid={Boolean(fieldError(error, "grade")) || undefined}
              />
            </Field>
          }
        />
      </FormGroup>
      <FormGroup title="About" description="Optional. Shown at the top of the class's page.">
        <Field
          label="Description"
          htmlFor={ids("description")}
          error={fieldError(error, "description")}
          className="sm:col-span-6"
        >
          <Textarea
            id={ids("description")}
            name="description"
            defaultValue={schoolClass?.description ?? ""}
            maxLength={2000}
          />
        </Field>
      </FormGroup>
    </AdminForm>
  );
}
