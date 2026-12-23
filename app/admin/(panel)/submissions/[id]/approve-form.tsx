"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { AdminForm, AsideSection, FormGroup, PreviewCard } from "@/components/admin/form";
import {
  resourceInitialValues,
  resourceInputOf,
  ResourceFields,
  suggestedTitle,
  type ResourceKindValue,
} from "@/components/admin/resources/resource-fields";
import { placeOf, SubjectPicker } from "@/components/admin/resources/subject-picker";
import type { PickerSubject } from "@/lib/admin/queries";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { approveSubmission } from "../actions";

/**
 * The details a submission is published with, starting from what the
 * student typed: the subject, what it is (a syllabus too), its year, title
 * and description. Approving publishes it and opens the new paper or note.
 */
export function ApproveForm({
  submission,
  place,
}: {
  /** Where the student sent it, e.g. "PU · BCA · Semester 1 · Microprocessor". */
  place: string;
  submission: {
    id: string;
    subjectId: string;
    kind: ResourceKindValue;
    year: number | null;
    examLabel: string | null;
  };
}) {
  const router = useRouter();
  // undefined: untouched, so the subject the student picked counts.
  const [picked, setPicked] = useState<PickerSubject | null | undefined>(undefined);
  const subjectId = picked === undefined ? submission.subjectId : (picked?.id ?? "");
  const defaults = {
    kind: submission.kind,
    year: submission.year,
    examLabel: submission.examLabel,
    title: null,
    unitNumber: null,
    unitTitle: null,
    description: null,
  };
  const approve = useActionMutation(approveSubmission, {
    onSuccess: ({ id }) => {
      toast.success("Approved and published");
      router.push(`/admin/resources/${id}`);
    },
  });
  const error = approve.error;

  return (
    <AdminForm
      mode="create"
      initial={resourceInitialValues(defaults)}
      onSubmit={(values) =>
        approve.mutateAsync({
          ...resourceInputOf(values),
          id: submission.id,
          subjectId,
          status: "published",
        } as Parameters<typeof approveSubmission>[0])
      }
      pending={approve.isPending}
      error={formMessage(error)}
      submitLabel="Approve and publish"
      idleHint="Publishes it on the subject page"
      aside={(values) => {
        const kind = (values.kind as ResourceKindValue) || submission.kind;
        return (
          <>
            <AsideSection label="Preview">
              <PreviewCard>
                <p className="truncate font-mono text-[11px] text-ink-muted">
                  {picked ? `${placeOf(picked)} · ${picked.name}` : picked === null ? "No subject chosen" : place}
                </p>
                <p className="mt-2 text-[15px] leading-snug font-medium text-ink">
                  {values.title?.trim() || suggestedTitle(values) || "Untitled"}
                </p>
                <p className="mt-2.5 text-xs text-ink-muted">{resourceKindLabel[kind]}</p>
              </PreviewCard>
            </AsideSection>
            <AsideSection label="Good to know">
              <ul className="grid list-disc gap-2 pl-4 text-[13px] leading-relaxed text-ink-soft marker:text-ink-faint">
                <li>The files are published as they are. To change them, reject this and upload your own.</li>
                <li>Approving takes it off the queue. The sender&rsquo;s name and email aren&rsquo;t kept.</li>
              </ul>
            </AsideSection>
          </>
        );
      }}
    >
      <FormGroup step={1} title="Subject" description="Moved to the wrong subject? Search for the right one.">
        <div className="sm:col-span-6">
          <SubjectPicker
            initialSubjectId={submission.subjectId}
            onChange={setPicked}
            error={fieldError(error, "subjectId")}
          />
        </div>
      </FormGroup>
      <ResourceFields
        firstStep={2}
        defaults={defaults}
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
