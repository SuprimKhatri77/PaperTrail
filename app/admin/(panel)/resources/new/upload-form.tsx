"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { FileDropzone } from "@/components/admin/resources/file-dropzone";
import { readResourceFields, ResourceFields } from "@/components/admin/resources/resource-fields";
import { SubjectPicker } from "@/components/admin/resources/subject-picker";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fieldError, useActionMutation } from "@/lib/admin/use-action";
import { checkFileSet } from "@/lib/catalog/files";
import { useUploadThing } from "@/lib/storage/uploadthing-client";
import { createResource } from "../actions";

function fileId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function UploadForm({ initialSubjectId }: { initialSubjectId?: string }) {
  const router = useRouter();
  // The server checks the subject exists; an unknown id just fails with a message.
  const [subjectId, setSubjectId] = useState(initialSubjectId ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [publish, setPublish] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Keys of files already in storage, so a failed save can retry without re-uploading.
  const [uploaded, setUploaded] = useState<Map<string, string>>(new Map());

  const { startUpload, isUploading } = useUploadThing("resourceFiles", {
    onUploadProgress: setProgress,
  });

  const create = useActionMutation(createResource, {
    onSuccess: ({ id }) => {
      toast.success(publish ? "Published" : "Saved as draft");
      router.push(`/admin/resources/${id}`);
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

  return (
    <form
      className="grid"
      onSubmit={async (event) => {
        event.preventDefault();
        setProblem(null);
        const form = event.currentTarget;
        if (!subjectId) return setProblem("Choose the subject this belongs to.");
        const check = checkFileSet(files.map((file) => ({ mimeType: file.type, sizeBytes: file.size })));
        if (!check.ok) return setProblem(check.error);

        const fileKeys = await uploadMissing();
        if (!fileKeys) return;
        create.mutate({
          ...readResourceFields(form),
          subjectId,
          status: publish ? "published" : "draft",
          fileKeys,
        } as Parameters<typeof createResource>[0]);
      }}
    >
      <Step number={1} title="Where it belongs" description="Search for the subject by name, code, program or semester.">
        <SubjectPicker initialSubjectId={initialSubjectId} onChange={setSubjectId} error={fieldError(create.error, "subjectId")} />
      </Step>

      <Step number={2} title="What it is" description="A question paper is filed by exam year; a note covers the whole subject or one unit.">
        <ResourceFields
          errors={{
            year: fieldError(create.error, "year"),
            examLabel: fieldError(create.error, "examLabel"),
            unitNumber: fieldError(create.error, "unitNumber"),
            unitTitle: fieldError(create.error, "unitTitle"),
            title: fieldError(create.error, "title"),
          }}
        />
      </Step>

      <Step number={3} title="Files" description="One PDF, or page images in reading order (move them up or down).">
        <FileDropzone files={files} onChange={setFiles} disabled={busy} progress={progress} />
      </Step>

      <div className="grid gap-4 px-4 py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-12">
        <div aria-hidden />
        <div className="grid max-w-2xl gap-4">
        {problem ? <Alert>{problem}</Alert> : null}
        {create.error && !problem ? <Alert>{create.error.message}</Alert> : null}
        <label className="inline-flex w-fit cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={publish}
            onChange={(event) => setPublish(event.target.checked)}
            className="size-4 accent-[var(--ink)]"
          />
          Publish now
          <span className="text-ink-muted">(otherwise saved as a draft only admins can see)</span>
        </label>
        <div>
          <Button type="submit" size="lg" pending={busy}>
            {isUploading ? "Uploading" : publish ? "Upload and publish" : "Upload as draft"}
          </Button>
        </div>
        </div>
      </div>
    </form>
  );
}

/** One numbered step of the upload, in the admin's form-section layout. */
function Step({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-5 border-b border-line px-4 py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-12">
      <div>
        <p className="font-mono text-[11px] text-ink-muted">step {String(number).padStart(2, "0")}</p>
        <h2 className="mt-1 text-sm font-medium text-ink">{title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{description}</p>
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}
