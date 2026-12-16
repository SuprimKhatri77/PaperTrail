"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, NextSteps, PreviewCard, UrlPreview } from "@/components/admin/form";
import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { createUniversity, updateUniversity } from "./actions";

type University = {
  id: string;
  name: string;
  slug: string;
  shortName: string | null;
  location: string | null;
  description: string | null;
};

export function UniversityForm({ university }: { university?: University }) {
  const ids = useFieldIds();
  const router = useRouter();
  const create = useActionMutation(createUniversity, {
    onSuccess: ({ id }) => {
      toast.success("University added");
      router.push(`/admin/universities/${id}`);
    },
  });
  const update = useActionMutation(updateUniversity, {
    onSuccess: () => {
      toast.success("Changes saved");
      router.refresh();
    },
  });
  const mutation = university ? update : create;
  const error = mutation.error;

  return (
    <AdminForm
      mode={university ? "edit" : "create"}
      initial={{
        name: university?.name ?? "",
        slug: university?.slug ?? "",
        shortName: university?.shortName ?? "",
        location: university?.location ?? "",
        description: university?.description ?? "",
      }}
      onSubmit={(values) => {
        const input = {
          name: values.name,
          slug: values.slug,
          shortName: values.shortName,
          location: values.location,
          description: values.description,
        };
        return university ? update.mutateAsync({ id: university.id, ...input }) : create.mutateAsync(input);
      }}
      pending={mutation.isPending}
      error={formMessage(error)}
      onDiscard={update.reset}
      submitLabel={university ? "Save changes" : "Add university"}
      cancelHref="/admin/universities"
      idleHint="Name and URL name are required."
      aside={(values) => (
        <>
          <AsideSection label="Preview">
            <PreviewCard>
              <p className="font-mono text-[11px] text-ink-muted">university</p>
              <p className="mt-1.5 text-[15px] leading-snug font-medium text-ink">{values.name || "University name"}</p>
              {values.shortName || values.location ? (
                <p className="mt-1 text-[13px] text-ink-soft">
                  {[values.shortName, values.location].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              {values.description ? (
                <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-ink-muted">{values.description}</p>
              ) : null}
              <div className="mt-3 border-t border-line pt-2.5">
                <UrlPreview prefix="/u/" slug={values.slug} />
              </div>
            </PreviewCard>
          </AsideSection>
          {university ? (
            <AsideSection label="Good to know">
              <p className="text-[13px] leading-relaxed text-ink-soft">
                Changing the URL name breaks links people have saved or shared.
              </p>
            </AsideSection>
          ) : (
            <AsideSection label="After this">
              <NextSteps
                steps={[
                  "Add its programs, such as BCA, on the university's page.",
                  "Add each program's subjects, semester by semester.",
                  "Upload past papers and notes to the subjects.",
                ]}
              />
            </AsideSection>
          )}
        </>
      )}
    >
      <FormGroup title="Name and address" description="What students see, and the page's URL.">
        <NameAndSlugFields
          defaultName={university?.name}
          defaultSlug={university?.slug}
          errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
          afterName={
            <Field
              label="Short name"
              htmlFor={ids("shortName")}
              hint="e.g. PU"
              error={fieldError(error, "shortName")}
              className="sm:col-span-2"
            >
              <Input id={ids("shortName")} name="shortName" defaultValue={university?.shortName ?? ""} maxLength={32} />
            </Field>
          }
          afterSlug={
            <Field
              label="Location"
              htmlFor={ids("location")}
              hint="City, country"
              error={fieldError(error, "location")}
              className="sm:col-span-2"
            >
              <Input id={ids("location")} name="location" defaultValue={university?.location ?? ""} maxLength={120} />
            </Field>
          }
        />
      </FormGroup>
      <FormGroup title="About" description="Optional. Shown at the top of the university's page.">
        <Field
          label="Description"
          htmlFor={ids("description")}
          error={fieldError(error, "description")}
          className="sm:col-span-6"
        >
          <Textarea
            id={ids("description")}
            name="description"
            defaultValue={university?.description ?? ""}
            maxLength={2000}
          />
        </Field>
      </FormGroup>
    </AdminForm>
  );
}
