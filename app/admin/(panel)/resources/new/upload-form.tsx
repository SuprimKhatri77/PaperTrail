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
      className="grid gap-10"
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
      <Step number={1} title="Where it belongs">
        <SubjectPicker initialSubjectId={initialSubjectId} onChange={setSubjectId} error={fieldError(create.error, "subjectId")} />
      </Step>

      <Step number={2} title="What it is">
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

      <Step number={3} title="Files">
        <FileDropzone files={files} onChange={setFiles} disabled={busy} progress={progress} />
      </Step>

      <div className="grid gap-4 border-t border-line pt-6">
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
    </form>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 md:grid-cols-[200px_1fr] md:gap-10">
      <h2 className="flex items-center gap-2.5 self-start text-[15px] font-medium">
        <span className="flex size-6 items-center justify-center rounded-full border border-line-strong font-mono text-xs text-ink-soft">
          {number}
        </span>
        {title}
      </h2>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  );
}
