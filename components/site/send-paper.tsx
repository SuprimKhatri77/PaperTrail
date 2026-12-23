"use client";

import { ArrowRight, CheckCircle, UploadSimple } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import { AsideSection, CheckRow, FormGroup, NextSteps, submitOnModEnter } from "@/components/admin/form";
import { FileDropzone } from "@/components/admin/resources/file-dropzone";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Sheet } from "@/components/ui/sheet";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { checkFileSet } from "@/lib/catalog/files";
import { measureImages } from "@/lib/catalog/measure-images";
import { formatFileSize } from "@/lib/catalog/resources";
import { useUploadThing } from "@/lib/storage/uploadthing-client";
import { sendSubmission } from "@/lib/submissions/actions";

type Kind = "question_paper" | "note";

export type SendPaperSubject = {
  id: string;
  name: string;
  /** "PU · BCA · Semester 1" or "Class 10". */
  place: string;
};

/**
 * "Have a paper or notes we're missing?" on subject and paper pages: opens a
 * panel where a student sends one in for this subject, no account needed.
 * It lands in the admin's review queue, not on the site.
 */
export function SendPaper({
  subject,
  defaultKind = "question_paper",
}: {
  subject: SendPaperSubject;
  defaultKind?: Kind;
}) {
  const [open, setOpen] = useState(false);
  // A sent form starts over the next time the panel opens; an unsent one keeps its draft.
  const [round, setRound] = useState(0);
  const sent = useRef(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex items-center gap-1.5 text-left text-[13px] font-medium text-ink"
      >
        <UploadSimple size={14} aria-hidden className="shrink-0 text-ink-muted" />
        <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
          Have a paper or notes we&rsquo;re missing?
        </span>
        <ArrowRight
          size={13}
          aria-hidden
          className="shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1"
        />
      </button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && sent.current) {
            sent.current = false;
            setRound((value) => value + 1);
          }
        }}
        title="Got one we don't? Send it in"
        description={`${subject.name} · ${subject.place}`}
      >
        <SendPaperForm
          key={round}
          subject={subject}
          defaultKind={defaultKind}
          onSent={() => (sent.current = true)}
          onAnother={() => {
            sent.current = false;
            setRound((value) => value + 1);
          }}
          onClose={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

function fileId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function SendPaperForm({
  subject,
  defaultKind,
  onSent,
  onAnother,
  onClose,
}: {
  subject: SendPaperSubject;
  defaultKind: Kind;
  onSent: () => void;
  onAnother: () => void;
  onClose: () => void;
}) {
  const ids = useFieldIds();
  const [kind, setKind] = useState<Kind>(defaultKind);
  const [year, setYear] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Keys of files already in storage, so a failed send can retry without uploading again.
  const [uploaded, setUploaded] = useState<Map<string, string>>(new Map());
  const submitting = useRef(false);

  const { startUpload, isUploading } = useUploadThing("submissionFiles", { onUploadProgress: setProgress });
  const send = useActionMutation(sendSubmission, {
    onSuccess: () => {
      setDone(true);
      onSent();
    },
    onError: (failure) => {
      submitting.current = false;
      // The server no longer has these uploads: upload the files again next time.
      if (failure.fieldErrors.fileKeys) setUploaded(new Map());
    },
  });
  const busy = isUploading || send.isPending;
  const error = send.error;

  const fileCheck = checkFileSet(files.map((file) => ({ mimeType: file.type, sizeBytes: file.size })));
  const yearNumber = Number(year);
  const yearDone = kind === "note" ? true : Number.isInteger(yearNumber) && yearNumber >= 1950;
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  async function uploadMissing(website: string): Promise<string[] | null> {
    const missing = files.filter((file) => !uploaded.has(fileId(file)));
    if (missing.length) {
      setProgress(0);
      try {
        const result = await startUpload(missing, { website });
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
        setProblem(
          error instanceof Error && error.message.startsWith("Slow down")
            ? error.message
            : "The upload didn't finish. Check your connection and try again.",
        );
        return null;
      } finally {
        setProgress(null);
      }
    }
    return files.map((file) => uploaded.get(fileId(file))!);
  }

  if (done) {
    return (
      <div className="lp-hatch flex min-h-full items-start justify-center px-4 py-10 sm:py-16">
        <div role="status" className="w-full max-w-md border border-line bg-surface px-6 py-8 text-center animate-fade">
          <CheckCircle size={28} className="mx-auto text-success" aria-hidden />
          <h2 className="mt-3 text-lg font-medium tracking-[-0.01em] text-ink">Dhanyabad! It&rsquo;s in the queue.</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            We&rsquo;ll check it&rsquo;s readable and really {subject.name}, then put it up on the subject page. Your
            name and email, if you gave them, stay with us.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="secondary" onClick={onAnother}>
              Send another
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      onKeyDown={submitOnModEnter}
      className="flex min-h-full flex-col"
      onSubmit={async (event) => {
        event.preventDefault();
        // ⌘↵ submits even while the button is disabled: don't send twice.
        if (busy || submitting.current) return;
        setProblem(null);
        send.reset();
        if (!fileCheck.ok) return setProblem(fileCheck.error);

        const data = new FormData(event.currentTarget);
        const text = (name: string) => String(data.get(name) ?? "").trim();
        submitting.current = true;
        const fileKeys = await uploadMissing(text("website"));
        if (!fileKeys) {
          submitting.current = false;
          return;
        }
        send.mutate({
          subjectId: subject.id,
          kind,
          year: text("year") === "" ? null : Number(text("year")),
          examLabel: kind === "question_paper" ? text("examLabel") : null,
          name: text("name"),
          email: text("email"),
          website: text("website"),
          fileKeys,
          imageSizes: await measureImages(files, fileKeys),
        });
      }}
    >
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col">
          {problem || formMessage(error) ? (
            <div className="border-b border-line px-4 py-4">
              <Alert>{problem ?? formMessage(error)}</Alert>
            </div>
          ) : null}

          <FormGroup step={1} title="The file" description="A clear PDF, or photos of each page in order.">
            <div className="sm:col-span-6">
              <FileDropzone files={files} onChange={setFiles} disabled={busy} progress={progress} />
              {fieldError(error, "fileKeys") ? (
                <p className="mt-2 text-xs text-danger" role="alert">
                  {fieldError(error, "fileKeys")}
                </p>
              ) : null}
            </div>
          </FormGroup>

          <FormGroup step={2} title="What it is" description={`For ${subject.name}.`}>
            <ChoiceGroup
              name="kind"
              legend="Type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "question_paper", label: "Question paper", hint: "A past exam, by year" },
                { value: "note", label: "Notes", hint: "For the whole subject or one unit" },
              ]}
              className="sm:col-span-6"
            />
            <Field
              label={kind === "question_paper" ? "Exam year" : "Year"}
              htmlFor={ids("year")}
              hint={kind === "question_paper" ? "e.g. 2024" : "Optional, when they were written"}
              error={fieldError(error, "year")}
              className="sm:col-span-2 sm:col-start-1"
            >
              <Input
                id={ids("year")}
                name="year"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                required={kind === "question_paper"}
                value={year}
                onChange={(event) => setYear(event.target.value)}
                aria-invalid={Boolean(fieldError(error, "year")) || undefined}
                className="font-mono tabular"
              />
            </Field>
            {kind === "question_paper" ? (
              <Field
                label="Exam"
                htmlFor={ids("examLabel")}
                hint="Optional, e.g. Fall regular or Back"
                error={fieldError(error, "examLabel")}
                className="sm:col-span-4"
              >
                <Input id={ids("examLabel")} name="examLabel" maxLength={80} autoComplete="off" />
              </Field>
            ) : null}
          </FormGroup>

          <FormGroup
            step={3}
            title="You"
            description="Optional. Only our admin sees these, never the site. Leave them empty to stay anonymous."
          >
            <Field label="Name" htmlFor={ids("name")} error={fieldError(error, "name")} className="sm:col-span-3">
              <Input
                id={ids("name")}
                name="name"
                maxLength={80}
                autoComplete="name"
                aria-invalid={Boolean(fieldError(error, "name")) || undefined}
              />
            </Field>
            <Field
              label="Email"
              htmlFor={ids("email")}
              hint="In case we have a question about the file"
              error={fieldError(error, "email")}
              className="sm:col-span-3"
            >
              <Input
                id={ids("email")}
                name="email"
                type="email"
                maxLength={254}
                autoComplete="email"
                aria-invalid={Boolean(fieldError(error, "email")) || undefined}
              />
            </Field>
            {/* The honeypot: off screen and skipped by keyboards and screen readers, so only bots fill it in. */}
            <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
              </label>
            </div>
          </FormGroup>
        </div>

        <aside className="border-t border-line bg-surface/50 lg:border-t-0 lg:border-l">
          <AsideSection label="Summary">
            <ul className="grid gap-3">
              <CheckRow
                done={fileCheck.ok}
                label="The file"
                detail={
                  files.length
                    ? `${files.length === 1 ? files[0].name : `${files.length} pages`} · ${formatFileSize(totalSize)}`
                    : "None added yet"
                }
              />
              <CheckRow
                done={yearDone}
                label={kind === "question_paper" ? "Question paper" : "Notes"}
                detail={kind === "question_paper" ? (year ? `Exam ${year}` : "Exam year needed") : year || "Any year"}
              />
            </ul>
          </AsideSection>
          <AsideSection label="What happens next">
            <NextSteps
              steps={[
                "We check it's readable and in the right subject.",
                `It goes up on ${subject.name}'s page for everyone, free.`,
                "Blurry, wrong or a duplicate? We quietly let it go.",
              ]}
            />
          </AsideSection>
        </aside>
      </div>

      {/* Like the admin's save bar, sticking to the bottom of the panel. */}
      <div className="sticky bottom-0 z-10 mt-auto flex items-center gap-3 border-t border-line bg-paper/90 px-4 py-3 backdrop-blur-md">
        <p className="min-w-0 truncate text-xs text-ink-muted">Free, no account needed</p>
        <span className="ml-auto hidden items-center gap-1 text-[11px] text-ink-muted sm:inline-flex" aria-hidden>
          <Kbd>⌘</Kbd>
          <Kbd>↵</Kbd>
          <span className="ml-1">to send</span>
        </span>
        <Button type="submit" pending={busy} className="ml-auto sm:ml-2">
          {isUploading ? "Uploading…" : "Send it in"}
        </Button>
      </div>
    </form>
  );
}
