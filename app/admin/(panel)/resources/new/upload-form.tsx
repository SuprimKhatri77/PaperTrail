"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  AsideSection,
  CheckRow,
  FormGroup,
  FormLayout,
  submitOnModEnter,
  useLiveValues,
  useResetAfterLeaving,
} from "@/components/admin/form";
import { FileDropzone } from "@/components/admin/resources/file-dropzone";
import { PublishSwitch } from "@/components/admin/resources/publish-switch";
import {
  resourceInitialValues,
  resourceInputOf,
  ResourceFields,
  type ResourceKindValue,
  suggestedTitle,
} from "@/components/admin/resources/resource-fields";
import { placeOf, SubjectPicker, usePresetSubject } from "@/components/admin/resources/subject-picker";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { PickerSubject } from "@/lib/admin/queries";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { checkFileSet } from "@/lib/catalog/files";
import { measureImages } from "@/lib/catalog/measure-images";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { useUpload } from "@/lib/storage/upload-client";
import { createResource, setResourceStatus } from "../actions";

function fileId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/** What the next upload keeps from the last one: admins upload a subject's papers one after another. */
type Carried = { subject: PickerSubject | null; kind: ResourceKindValue; publish: boolean };

/** One upload of this visit, listed in the rail. */
type Uploaded = { id: string; title: string; subject: string; status: "published" | "draft" };

/**
 * Upload a paper or note: the subject, what it is, its title and the files on
 * the left; on the right a summary that ticks off each part as it's filled
 * in, with the publish switch and the upload button (below the fields on
 * phones). After an upload the form stays for the next one: it keeps the
 * subject, the kind and the publish switch, clears the rest, and lists what
 * was uploaded.
 */
export function UploadForm({ initialSubjectId, initialYear }: { initialSubjectId?: string; initialYear?: number }) {
  const [round, setRound] = useState(0);
  const [carried, setCarried] = useState<Carried | null>(null);
  const [recent, setRecent] = useState<Uploaded[]>([]);
  // What just happened, above the list. Not a toast: toasts pile up over the rail, on the list's Hide buttons.
  const [notice, setNotice] = useState("");
  // Leaving the page after an upload: the next visit gets a new, empty form and an empty list.
  const resetAfterLeaving = useResetAfterLeaving(() => {
    setCarried(null);
    setRecent([]);
    setNotice("");
    setRound((value) => value + 1);
  });

  const hide = useActionMutation(setResourceStatus, {
    onSuccess: (_, { id }) => {
      setRecent((list) => list.map((item) => (item.id === id ? { ...item, status: "draft" } : item)));
      const title = recent.find((item) => item.id === id)?.title;
      setNotice(title ? `Moved to drafts: ${title}` : "Moved to drafts");
    },
    onError: (failure) => toast.error(failure.message),
  });

  return (
    <Upload
      key={round}
      initialSubjectId={carried ? undefined : initialSubjectId}
      initialYear={carried ? undefined : initialYear}
      carried={carried}
      recent={recent}
      notice={notice}
      onHide={(id) => hide.mutate({ id, status: "draft" })}
      onSaved={(upload, next) => {
        resetAfterLeaving();
        setRecent((list) => [upload, ...list]);
        setCarried(next);
        setRound((value) => value + 1);
        setNotice(upload.status === "published" ? `Published: ${upload.title}` : `Saved as a draft: ${upload.title}`);
      }}
    />
  );
}

function Upload({
  initialSubjectId,
  initialYear,
  carried,
  recent,
  notice,
  onHide,
  onSaved,
}: {
  initialSubjectId?: string;
  initialYear?: number;
  carried: Carried | null;
  recent: Uploaded[];
  notice: string;
  onHide: (id: string) => void;
  onSaved: (upload: Uploaded, next: Carried) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  // undefined: untouched, so a subject preselected by the link (?subject=) counts.
  const [picked, setPicked] = useState<PickerSubject | null | undefined>(carried?.subject ?? undefined);
  const preset = usePresetSubject(initialSubjectId);
  const subject = picked === undefined ? (preset.data ?? null) : picked;
  // A preset counts while it loads; once settled, only if it was found (a
  // deleted subject must not let the files upload first and fail after).
  const subjectId =
    picked !== undefined
      ? (picked?.id ?? "")
      : initialSubjectId && preset.isPending
        ? initialSubjectId
        : (subject?.id ?? "");

  const defaults = carried ? { kind: carried.kind } : initialYear ? { year: initialYear } : undefined;
  const { values, track } = useLiveValues(resourceInitialValues(defaults));
  const [files, setFiles] = useState<File[]>([]);
  const [publish, setPublish] = useState(carried?.publish ?? true);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Keys of files already in storage, so a failed save can retry without re-uploading.
  const [uploaded, setUploaded] = useState<Map<string, string>>(new Map());

  const { startUpload, isUploading } = useUpload("resource", {
    onUploadProgress: setProgress,
  });

  // The next upload starts where the typing does: the year of a paper, else the title.
  useEffect(() => {
    if (!carried) return;
    const field = formRef.current?.querySelector<HTMLInputElement>(
      carried.kind === "question_paper" ? 'input[name="year"]' : 'input[name="title"]',
    );
    field?.focus();
    field?.select();
  }, [carried]);

  // Set by "Upload anyway", for the one save after it.
  const allowDuplicate = useRef(false);

  // One upload at a time: locked from submit until the save fails, or for
  // good once it succeeds (the form starts over for the next one).
  const submitting = useRef(false);
  const create = useActionMutation(createResource, {
    onSuccess: ({ id, title }, input) => {
      onSaved(
        { id, title, subject: subject?.name ?? "", status: input.status === "published" ? "published" : "draft" },
        { subject, kind: input.kind, publish },
      );
    },
    onError: (failure) => {
      submitting.current = false;
      // The server no longer has these uploads: upload the files again next time.
      if (failure.fieldErrors.fileKeys) setUploaded(new Map());
    },
  });
  const duplicate = fieldError(create.error, "duplicate");

  const busy = isUploading || create.isPending;

  /** A removed file's upload is forgotten, so adding it back uploads it again. */
  function changeFiles(next: File[]) {
    setFiles(next);
    const kept = new Set(next.map(fileId));
    setUploaded((current) => new Map([...current].filter(([id]) => kept.has(id))));
  }

  async function uploadMissing(): Promise<string[] | null> {
    const missing = files.filter((file) => !uploaded.has(fileId(file)));
    if (missing.length) {
      setProgress(0);
      try {
        const result = await startUpload(missing);
        if (!result || result.length !== missing.length) throw new Error("incomplete");
        const next = new Map(uploaded);
        // Match results back to files by name and size: completion order can differ.
        const pool = [...result];
        for (const file of missing) {
          const at = pool.findIndex((item) => item.name === file.name && item.size === file.size);
          const [match] = pool.splice(at === -1 ? 0 : at, 1);
          next.set(fileId(file), match.key);
        }
        setUploaded(next);
        return files.map((file) => next.get(fileId(file))!);
      } catch (error) {
        // The uploader's messages are written to be shown (signed out, too big, not set up).
        setProblem(
          error instanceof Error ? error.message : "The upload did not finish. Check your connection and try again.",
        );
        return null;
      } finally {
        setProgress(null);
      }
    }
    return files.map((file) => uploaded.get(fileId(file))!);
  }

  // The summary's checklist, from what's filled in so far.
  const kind = values.kind === "note" || values.kind === "syllabus" ? values.kind : "question_paper";
  const year = Number(values.year);
  const detailsDone =
    kind === "question_paper"
      ? Number.isInteger(year) && year >= 1950
      : kind === "syllabus"
        ? !values.year || (Number.isInteger(year) && year >= 1950)
        : values.scope !== "unit" || Number(values.unitNumber) >= 1;
  const title = values.title?.trim() || suggestedTitle(values);
  const fileCheck = checkFileSet(files.map((file) => ({ mimeType: file.type, sizeBytes: file.size })));
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <form
      ref={formRef}
      onChange={track}
      onKeyDown={submitOnModEnter}
      onSubmit={async (event) => {
        event.preventDefault();
        // ⌘↵ submits even while the button is disabled: don't upload twice.
        if (busy || submitting.current) return;
        setProblem(null);
        const form = event.currentTarget;
        if (!subjectId) return setProblem("Choose the subject this belongs to.");
        if (!fileCheck.ok) return setProblem(fileCheck.error);

        submitting.current = true;
        const fileKeys = await uploadMissing();
        if (!fileKeys) {
          submitting.current = false;
          return;
        }
        const data: Record<string, string> = {};
        for (const [key, value] of new FormData(form)) if (typeof value === "string") data[key] = value;
        const anyway = allowDuplicate.current;
        allowDuplicate.current = false;
        create.mutate({
          ...resourceInputOf(data),
          subjectId,
          status: publish ? "published" : "draft",
          fileKeys,
          imageSizes: await measureImages(files, fileKeys),
          allowDuplicate: anyway,
        } as Parameters<typeof createResource>[0]);
      }}
    >
      <FormLayout
        aside={
          <>
            <AsideSection label="Summary">
              <ul className="grid gap-3.5">
                <CheckRow
                  done={Boolean(subject)}
                  label="Subject"
                  detail={subject ? `${subject.name} · ${placeOf(subject)}` : "Not chosen yet"}
                />
                <CheckRow
                  done={detailsDone}
                  label={resourceKindLabel[kind]}
                  detail={
                    kind === "question_paper"
                      ? [values.year, values.examLabel].filter(Boolean).join(" · ") || "Exam year needed"
                      : kind === "syllabus"
                        ? values.year
                          ? `From ${values.year}`
                          : "Year optional"
                        : values.scope === "unit"
                          ? values.unitNumber
                            ? `Unit ${values.unitNumber}`
                            : "Unit number needed"
                          : "Whole subject"
                  }
                />
                <CheckRow done={Boolean(title)} label="Title" detail={title || "Suggested once the year is in"} />
                <CheckRow
                  done={files.length > 0 && fileCheck.ok}
                  label="Files"
                  detail={
                    files.length === 0
                      ? "None added yet"
                      : `${files.length} ${files.length === 1 ? "file" : "files"} · ${formatFileSize(totalSize)}${fileCheck.ok ? "" : " · see the message"}`
                  }
                />
              </ul>
            </AsideSection>
            <AsideSection label="Publish">
              <PublishSwitch publish={publish} onChange={setPublish} />
            </AsideSection>
            <div className="grid gap-3 px-5 py-5">
              {problem ? <Alert>{problem}</Alert> : null}
              {create.error && !problem ? (
                <Alert>
                  {create.error.message}
                  {duplicate ? (
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                      <Link
                        href={`/admin/resources/${duplicate}` as Route}
                        target="_blank"
                        className="underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
                      >
                        See it
                      </Link>
                      <button
                        type="button"
                        className="underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
                        onClick={() => {
                          allowDuplicate.current = true;
                          formRef.current?.requestSubmit();
                        }}
                      >
                        Upload anyway
                      </button>
                    </span>
                  ) : null}
                </Alert>
              ) : null}
              <Button type="submit" size="lg" pending={busy} className="w-full">
                {isUploading ? "Uploading" : publish ? "Upload and publish" : "Upload as draft"}
              </Button>
              <p className="hidden items-center justify-center gap-1 text-[11px] text-ink-muted sm:flex" aria-hidden>
                <Kbd>⌘</Kbd>
                <Kbd>↵</Kbd>
                <span className="ml-1">from any field</span>
              </p>
            </div>
            {recent.length ? (
              <AsideSection label="Uploaded just now" className="border-t">
                <p role="status" className="mb-3 text-xs text-ink">
                  {notice}
                </p>
                <ul className="grid gap-3">
                  {recent.map((item) => (
                    <li key={item.id} className="grid min-w-0 gap-0.5 text-sm">
                      <Link
                        href={`/admin/resources/${item.id}` as Route}
                        className="truncate font-medium text-ink underline decoration-ink/20 underline-offset-4 hover:decoration-ink"
                      >
                        {item.title}
                      </Link>
                      <span className="flex min-w-0 items-center gap-2 text-xs text-ink-muted">
                        <span className="truncate">
                          {item.subject}
                          {item.status === "draft" ? " · draft" : ""}
                        </span>
                        {item.status === "published" ? (
                          <button
                            type="button"
                            onClick={() => onHide(item.id)}
                            className="shrink-0 underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
                          >
                            Hide
                          </button>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </AsideSection>
            ) : null}
          </>
        }
      >
        <FormGroup step={1} title="Subject" description="Search by name, code, program or semester.">
          <div className="sm:col-span-6">
            <SubjectPicker
              initialSubjectId={initialSubjectId}
              initialSubject={carried?.subject}
              onChange={setPicked}
              error={fieldError(create.error, "subjectId")}
            />
          </div>
        </FormGroup>

        <ResourceFields
          firstStep={2}
          defaults={defaults}
          errors={{
            year: fieldError(create.error, "year"),
            examLabel: fieldError(create.error, "examLabel"),
            unitNumber: fieldError(create.error, "unitNumber"),
            unitTitle: fieldError(create.error, "unitTitle"),
            title: fieldError(create.error, "title"),
            description: fieldError(create.error, "description"),
          }}
        />

        <FormGroup step={4} title="Files" description="One PDF, or page images in reading order.">
          <div className="sm:col-span-6">
            <FileDropzone files={files} onChange={changeFiles} disabled={busy} progress={progress} />
          </div>
        </FormGroup>
      </FormLayout>
    </form>
  );
}
