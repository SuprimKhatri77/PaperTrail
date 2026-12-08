"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { createSchoolClass, updateSchoolClass } from "./actions";

type SchoolClass = {
  id: string;
  name: string;
  slug: string;
  grade: number;
  description: string | null;
};

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "");
  return {
    name: text("name"),
    slug: text("slug"),
    grade: text("grade"),
    description: text("description"),
  };
}

export function ClassForm({ schoolClass }: { schoolClass?: SchoolClass }) {
  const router = useRouter();
  const create = useActionMutation(createSchoolClass, {
    onSuccess: ({ id }) => {
      toast.success("Class added");
      router.push(`/admin/classes/${id}`);
    },
  });
  const update = useActionMutation(updateSchoolClass, {
    onSuccess: () => toast.success("Changes saved"),
  });
  const mutation = schoolClass ? update : create;
  const error = mutation.error;

  return (
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const values = readForm(event.currentTarget);
        if (schoolClass) update.mutate({ id: schoolClass.id, ...values });
        else create.mutate(values);
      }}
    >
      {error && !Object.keys(error.fieldErrors).length ? <Alert>{error.message}</Alert> : null}
      <NameAndSlugFields
        defaultName={schoolClass?.name}
        defaultSlug={schoolClass?.slug}
        urlPrefix="/class/"
        errors={{ name: fieldError(error, "name"), slug: fieldError(error, "slug") }}
      />
      <Field label="Grade" htmlFor="grade" hint="1 to 12. Each grade can have one class." error={fieldError(error, "grade")}>
        <Input
          id="grade"
          name="grade"
          type="number"
          min={1}
          max={12}
          required
          defaultValue={schoolClass?.grade ?? ""}
          className="sm:max-w-32"
          aria-invalid={Boolean(fieldError(error, "grade")) || undefined}
        />
      </Field>
      <Field label="Description" htmlFor="description" hint="Optional. Shown on the class page.">
        <Textarea id="description" name="description" defaultValue={schoolClass?.description ?? ""} maxLength={2000} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" pending={mutation.isPending}>
          {schoolClass ? "Save changes" : "Add class"}
        </Button>
        {schoolClass ? null : (
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
