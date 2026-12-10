"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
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
import {
  resourceInitialValues,
  resourceInputOf,
  ResourceFields,
  suggestedTitle,
} from "@/components/admin/resources/resource-fields";
import { placeOf, SubjectPicker, usePresetSubject } from "@/components/admin/resources/subject-picker";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { PickerSubject } from "@/lib/admin/queries";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { checkFileSet } from "@/lib/catalog/files";
import { formatFileSize, resourceKindLabel } from "@/lib/catalog/resources";
import { useUploadThing } from "@/lib/storage/uploadthing-client";
import { cn } from "@/lib/utils";
import { createResource } from "../actions";

function fileId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/**
 * Upload a paper or note: the subject, what it is, its title and the files on
 * the left; on the right a summary that ticks off each part as it's filled
 * in, with the publish switch and the upload button (below the fields on
 * phones).
 */
export function UploadForm({ initialSubjectId }: { initialSubjectId?: string }) {
  // After an upload, the next visit gets a new, empty form (subject, fields,
  // files and the finished save's lock all start over).
  const [round, setRound] = useState(0);
  const resetAfterLeaving = useResetAfterLeaving(() => setRound((value) => value + 1));
  return <Upload key={round} initialSubjectId={initialSubjectId} onSaved={resetAfterLeaving} />;
}

function Upload({ initialSubjectId, onSaved }: { initialSubjectId?: string; onSaved: () => void }) {
  const router = useRouter();
  // undefined: untouched, so a subject preselected by the link (?subject=) counts.
  const [picked, setPicked] = useState<PickerSubject | null | undefined>(undefined);
  const preset = usePresetSubject(initialSubjectId);
  const subject = picked === undefined ? (preset.data ?? null) : picked;
  // A preset counts while it loads; once settled, only if it was found (a
  // deleted subject must not let the files upload first and fail after).
  const subjectId =
    picked !== undefined ? (picked?.id ?? "") : initialSubjectId && preset.isPending ? initialSubjectId : (subject?.id ?? "");

  const { values, track } = useLiveValues(resourceInitialValues());
  const [files, setFiles] = useState<File[]>([]);
  const [publish, setPublish] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Keys of files already in storage, so a failed save can retry without re-uploading.
  const [uploaded, setUploaded] = useState<Map<string, string>>(new Map());

  const { startUpload, isUploading } = useUploadThing("resourceFiles", {
    onUploadProgress: setProgress,
  });

  // One upload at a time: locked from submit until the save fails, or for
  // good once it succeeds (the page moves on to the new record).
  const submitting = useRef(false);
  const create = useActionMutation(createResource, {
    onSuccess: ({ id }) => {
      onSaved();
      toast.success(publish ? "Published" : "Saved as draft");
      router.push(`/admin/resources/${id}`);
    },
    onError: () => {
      submitting.current = false;
    },
  });

  const busy = isUploading || create.isPending;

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
        const message = error instanceof Error && /token|unauthori/i.test(error.message)
          ? "Uploads are not configured or you were signed out. Check UPLOADTHING_TOKEN, then sign in again."
          : "The upload did not finish. Check your connection and try again.";
        setProblem(message);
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
        create.mutate({
          ...resourceInputOf(data),
          subjectId,
          status: publish ? "published" : "draft",
          fileKeys,
          imageSizes: await measureImages(files, fileKeys),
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
                        ? values.year ? `From ${values.year}` : "Year optional"
                        : values.scope === "unit"
                        ? values.unitNumber ? `Unit ${values.unitNumber}` : "Unit number needed"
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
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  role="switch"
                  checked={publish}
                  onChange={(event) => setPublish(event.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    "relative mt-0.5 h-4 w-7 shrink-0 border transition-colors duration-200 peer-focus-visible:ring-3 peer-focus-visible:ring-ink/10",
                    publish ? "border-ink bg-ink" : "border-line-strong bg-paper",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-[2px] size-2.5 transition-[left,background-color] duration-200 ease-out",
                      publish ? "left-[14px] bg-paper" : "left-[2px] bg-ink-muted",
                    )}
                  />
                </span>
                <span className="text-[13px] leading-snug">
                  <span className="block text-ink">{publish ? "Publish now" : "Save as a draft"}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {publish ? "Students can see it right away." : "Only admins can see it until you publish."}
                  </span>
                </span>
              </label>
            </AsideSection>
            <div className="grid gap-3 px-5 py-5">
              {problem ? <Alert>{problem}</Alert> : null}
              {create.error && !problem ? <Alert>{create.error.message}</Alert> : null}
              <Button type="submit" size="lg" pending={busy} className="w-full">
                {isUploading ? "Uploading" : publish ? "Upload and publish" : "Upload as draft"}
              </Button>
              <p className="hidden items-center justify-center gap-1 text-[11px] text-ink-muted sm:flex" aria-hidden>
                <Kbd>⌘</Kbd>
                <Kbd>↵</Kbd>
                <span className="ml-1">from any field</span>
              </p>
            </div>
          </>
        }
      >
        <FormGroup step={1} title="Subject" description="Search by name, code, program or semester.">
          <div className="sm:col-span-6">
            <SubjectPicker initialSubjectId={initialSubjectId} onChange={setPicked} error={fieldError(create.error, "subjectId")} />
          </div>
        </FormGroup>

        <ResourceFields
          firstStep={2}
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
            <FileDropzone files={files} onChange={setFiles} disabled={busy} progress={progress} />
          </div>
        </FormGroup>
      </FormLayout>
    </form>
  );
}

/**
 * Each image's pixel size, by storage key, so the public page can reserve
 * the right space before the scan loads. An image the browser can't decode
 * is left out (the page falls back to an A4-shaped box).
 */
async function measureImages(files: File[], keys: string[]) {
  const sizes: Record<string, { width: number; height: number }> = {};
  await Promise.all(
    files.map(async (file, index) => {
      if (!file.type.startsWith("image/")) return;
      try {
        const bitmap = await createImageBitmap(file);
        sizes[keys[index]] = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
      } catch {
        // Unreadable here; the server still accepts the file.
      }
    }),
  );
  return sizes;
}
