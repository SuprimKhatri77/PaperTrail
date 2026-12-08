"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { createUniversity, updateUniversity } from "./actions";

type University = {
  id: string;
  name: string;
  slug: string;
  shortName: string | null;
  location: string | null;
  website: string | null;
  description: string | null;
};

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "");
  return {
    name: text("name"),
    slug: text("slug"),
    shortName: text("shortName"),
    location: text("location"),
    website: text("website"),
    description: text("description"),
  };
}

export function UniversityForm({ university }: { university?: University }) {
  const router = useRouter();
  const create = useActionMutation(createUniversity, {
    onSuccess: ({ id }) => {
      toast.success("University added");
      router.push(`/admin/universities/${id}`);
    },
  });
  const update = useActionMutation(updateUniversity, {
    onSuccess: () => toast.success("Changes saved"),
  });
  const mutation = university ? update : create;
  const error = mutation.error;

  return (
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const values = readForm(event.currentTarget);
        if (university) update.mutate({ id: university.id, ...values });
        else create.mutate(values);
      }}
    >
      {error && !error.fieldErrors.name && !error.fieldErrors.slug ? <Alert>{error.message}</Alert> : null}
      <NameAndSlugFields
        defaultName={university?.name}
        defaultSlug={university?.slug}
        urlPrefix="/u/"
        errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Short name" htmlFor="shortName" hint="e.g. PU" error={fieldError(error, "shortName")}>
          <Input id="shortName" name="shortName" defaultValue={university?.shortName ?? ""} maxLength={32} />
        </Field>
        <Field label="Location" htmlFor="location" hint="City, country" error={fieldError(error, "location")}>
          <Input id="location" name="location" defaultValue={university?.location ?? ""} maxLength={120} />
        </Field>
      </div>
      <Field label="Website" htmlFor="website" error={fieldError(error, "website")}>
        <Input
          id="website"
          name="website"
          type="url"
          placeholder="https://"
          defaultValue={university?.website ?? ""}
        />
      </Field>
      <Field label="Description" htmlFor="description" hint="Optional. Shown on the university page.">
        <Textarea id="description" name="description" defaultValue={university?.description ?? ""} maxLength={2000} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={mutation.isPending}>
          {university ? "Save changes" : "Add university"}
        </Button>
        {university ? null : (
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
