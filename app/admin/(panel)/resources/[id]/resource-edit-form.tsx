"use client";

import { toast } from "sonner";

import { readResourceFields, ResourceFields, type ResourceDefaults } from "@/components/admin/resources/resource-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { updateResource } from "../actions";

export function ResourceEditForm({
  resource,
}: {
  resource: ResourceDefaults & { id: string; subjectId: string; status: "draft" | "published" };
}) {
  const update = useActionMutation(updateResource, { onSuccess: () => toast.success("Changes saved") });
  const error = update.error;

  return (
    <form
      className="grid max-w-2xl gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate({
          ...readResourceFields(event.currentTarget),
          id: resource.id,
          subjectId: resource.subjectId,
          status: resource.status,
        } as Parameters<typeof updateResource>[0]);
      }}
    >
      {error && Object.keys(error.fieldErrors).length === 0 ? <Alert>{error.message}</Alert> : null}
      <ResourceFields
        defaults={resource}
        errors={{
          year: fieldError(error, "year"),
          examLabel: fieldError(error, "examLabel"),
          unitNumber: fieldError(error, "unitNumber"),
          unitTitle: fieldError(error, "unitTitle"),
          title: fieldError(error, "title"),
        }}
      />
      <div>
        <Button type="submit" pending={update.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
