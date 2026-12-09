"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, PreviewCard } from "@/components/admin/form";
import {
  resourceInitialValues,
  resourceInputOf,
  ResourceFields,
  suggestedTitle,
  type ResourceDefaults,
} from "@/components/admin/resources/resource-fields";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { updateResource } from "../actions";

export function ResourceEditForm({
  resource,
  place,
}: {
  resource: ResourceDefaults & { id: string; subjectId: string; status: "draft" | "published" };
  /** Where it belongs, e.g. "PU · BCA · Semester 1 · Microeconomics". */
  place: string;
}) {
  const router = useRouter();
  const update = useActionMutation(updateResource, {
    onSuccess: () => {
      toast.success("Changes saved");
      router.refresh();
    },
  });
  const error = update.error;

  return (
    <AdminForm
      mode="edit"
      initial={resourceInitialValues(resource)}
      onSubmit={(values) =>
        update.mutateAsync({
          ...resourceInputOf(values),
          id: resource.id,
          subjectId: resource.subjectId,
          status: resource.status,
        } as Parameters<typeof updateResource>[0])
      }
      pending={update.isPending}
      error={formMessage(error)}
      submitLabel="Save changes"
      onDiscard={update.reset}
      aside={(values) => {
        const kind = (values.kind as ResourceDefaults["kind"]) || resource.kind;
        return (
          <>
            <AsideSection label="Preview">
              <PreviewCard>
                <p className="truncate font-mono text-[11px] text-ink-muted">{place}</p>
                <p className="mt-2 text-[15px] leading-snug font-medium text-ink">
                  {values.title?.trim() || suggestedTitle(values) || "Untitled"}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <StatusBadge status={resource.status} />
                  <span className="text-xs text-ink-muted">{resourceKindLabel[kind]}</span>
                </div>
                {values.description ? (
                  <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-ink-muted">{values.description}</p>
                ) : null}
              </PreviewCard>
            </AsideSection>
            <AsideSection label="Good to know">
              <ul className="grid list-disc gap-2 pl-4 text-[13px] leading-relaxed text-ink-soft marker:text-ink-faint">
                <li>To replace the files, delete this and upload again.</li>
                <li>Publishing and drafts are switched from the top of the page.</li>
              </ul>
            </AsideSection>
          </>
        );
      }}
    >
      <ResourceFields
        defaults={resource}
        errors={{
          year: fieldError(error, "year"),
          examLabel: fieldError(error, "examLabel"),
          unitNumber: fieldError(error, "unitNumber"),
          unitTitle: fieldError(error, "unitTitle"),
          title: fieldError(error, "title"),
          description: fieldError(error, "description"),
        }}
      />
    </AdminForm>
  );
}
