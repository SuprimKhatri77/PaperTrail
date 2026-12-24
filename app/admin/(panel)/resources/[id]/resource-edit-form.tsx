"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, PreviewCard } from "@/components/admin/form";
import {
  resourceInitialValues,
  resourceInputOf,
  ResourceFields,
  suggestedTitle,
  type ResourceDefaults,
} from "@/components/admin/resources/resource-fields";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { updateResource } from "../actions";

export function ResourceEditForm({
  resource,
  place,
  subjectPath,
}: {
  resource: ResourceDefaults & { id: string; subjectId: string; slug: string; status: "draft" | "published" };
  /** Where it belongs, e.g. "PU · BCA · Semester 1 · Microeconomics". */
  place: string;
  /** The subject page's path, which the address hangs off. */
  subjectPath: string;
}) {
  const router = useRouter();
  const ids = useFieldIds();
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
      initial={{ ...resourceInitialValues(resource), slug: resource.slug }}
      onSubmit={(values) =>
        update.mutateAsync({
          ...resourceInputOf(values),
          slug: values.slug?.trim() || undefined,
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
                <li>Changing the title or years keeps the page address, so shared links keep working.</li>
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
      <FormGroup title="Page address" description="Change it only if it's wrong: the old address will redirect here.">
        <Field
          label="Address"
          htmlFor={ids("slug")}
          error={fieldError(error, "slug")}
          hint={<span className="font-mono break-all">{subjectPath}/…</span>}
          className="sm:col-span-4"
        >
          <Input id={ids("slug")} name="slug" defaultValue={resource.slug} maxLength={80} spellCheck={false} />
        </Field>
      </FormGroup>
    </AdminForm>
  );
}
