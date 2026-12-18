"use client";

import { CheckCircle, UploadSimple, WarningCircle, X } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { AsideSection, CheckRow, FormGroup, FormLayout, useResetAfterLeaving } from "@/components/admin/form";
import { bulkDefaultTitle, bulkRowProblem } from "@/components/admin/resources/bulk-rows";
import { PublishSwitch } from "@/components/admin/resources/publish-switch";
import { resourceInputOf } from "@/components/admin/resources/resource-fields";
import { placeOf, SubjectPicker, usePresetSubject } from "@/components/admin/resources/subject-picker";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { inputClasses } from "@/components/ui/input";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import type { ActionResult } from "@/lib/admin/action";
import type { PickerSubject } from "@/lib/admin/queries";
import { guessFromFilename } from "@/lib/catalog/filename-guess";
import { formatFileSize } from "@/lib/catalog/resources";
import { yearsText } from "@/lib/catalog/years";
import type { ResourceKind } from "@/lib/db/schema";
import { uploadFiles } from "@/lib/storage/uploadthing-client";
import { cn } from "@/lib/utils";
import { createResource } from "../actions";

/** Per batch; more is easier to check in two goes. */
const maxFiles = 20;
const uploadsAtOnce = 3;

const kindPlural: Record<ResourceKind, [string, string]> = {
  question_paper: ["question paper", "question papers"],
  note: ["note", "notes"],
  syllabus: ["syllabus", "syllabi"],
};
const counted = (count: number, kind: ResourceKind) => `${count} ${kindPlural[kind][count === 1 ? 0 : 1]}`;

type Phase =
  | { name: "ready" }
  | { name: "uploading"; progress: number }
  | { name: "uploaded" }
  | { name: "saving" }
  | { name: "saved"; id: string }
  | { name: "failed"; error: string };

type Row = {
  id: string;
  file: File;
  year: string;
  examLabel: string;
  unitNumber: string;
  title: string;
  /** Storage key once uploaded, so a retry saves without uploading again. */
  key: string | null;
  phase: Phase;
};

/**
 * Many PDFs for one subject at once, one paper, note or syllabus each. The
 * details are guessed from the file names and editable per row. Each file
 * uploads and saves on its own: a failure leaves the others saved and can be
 * retried.
 */
export function BulkUploadForm({ initialSubjectId }: { initialSubjectId?: string }) {
  // Once everything is saved, the next visit (or "Upload more") starts over.
  const [round, setRound] = useState(0);
  const resetAfterLeaving = useResetAfterLeaving(() => setRound((value) => value + 1));
  return (
    <BulkUpload
      key={round}
      initialSubjectId={initialSubjectId}
      onDone={resetAfterLeaving}
      onRestart={() => setRound((value) => value + 1)}
    />
  );
}

function BulkUpload({
  initialSubjectId,
  onDone,
  onRestart,
}: {
  initialSubjectId?: string;
  onDone: () => void;
  onRestart: () => void;
}) {
  const [picked, setPicked] = useState<PickerSubject | null | undefined>(undefined);
  const preset = usePresetSubject(initialSubjectId);
  const subject = picked === undefined ? (preset.data ?? null) : picked;

  const [kind, setKind] = useState<ResourceKind>("question_paper");
  const [rows, setRows] = useState<Row[]>([]);
  const [publish, setPublish] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);

  const saved = rows.filter((row) => row.phase.name === "saved");
  const unsaved = rows.filter((row) => row.phase.name !== "saved");
  const withProblems = unsaved.filter((row) => bulkRowProblem(row, kind));
  const allSaved = rows.length > 0 && unsaved.length === 0;
  // The subject and type are the batch's: fixed once anything is saved to them.
  const locked = running || saved.length > 0;

  function update(id: string, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function edit(id: string, field: "year" | "examLabel" | "unitNumber" | "title", value: string) {
    // An edit answers a failed save's error; the upload itself is kept.
    setRows((current) =>
      current.map((row) =>
        row.id === id
          ? { ...row, [field]: value, phase: row.phase.name === "failed" ? { name: "ready" } : row.phase }
          : row,
      ),
    );
  }

  function add(list: FileList | null) {
    if (!list?.length) return;
    const incoming = Array.from(list);
    const pdfs = incoming.filter((file) => file.type === "application/pdf");
    const known = new Set(rows.map((row) => `${row.file.name}:${row.file.size}:${row.file.lastModified}`));
    const fresh = pdfs.filter((file) => !known.has(`${file.name}:${file.size}:${file.lastModified}`));
    const room = Math.max(0, maxFiles - rows.length);
    const added = fresh.slice(0, room);

    const notes = [
      incoming.length > pdfs.length &&
        `${incoming.length - pdfs.length} not a PDF (page images go through the single upload)`,
      fresh.length > room && `${fresh.length - room} over the ${maxFiles}-file limit`,
    ].filter(Boolean);
    setSkipped(notes.length ? `Skipped ${notes.join(", ")}.` : null);
    setProblem(null);

    setRows((current) => [
      ...current,
      ...added.map((file): Row => {
        const guess = guessFromFilename(file.name);
        return {
          id: crypto.randomUUID(),
          file,
          year: guess.year ? yearsText(guess) : "",
          examLabel: guess.examLabel ?? "",
          unitNumber: guess.unitNumber ? String(guess.unitNumber) : "",
          title: "",
          key: null,
          phase: { name: "ready" },
        };
      }),
    ]);
  }

  async function upload(row: Row) {
    update(row.id, { phase: { name: "uploading", progress: 0 } });
    try {
      const [result] = await uploadFiles("resourceFiles", {
        files: [row.file],
        onUploadProgress: ({ progress }) => update(row.id, { phase: { name: "uploading", progress } }),
      });
      if (!result) throw new Error("incomplete");
      update(row.id, { key: result.key, phase: { name: "uploaded" } });
      return result.key;
    } catch (error) {
      const message =
        error instanceof Error && /token|unauthori/i.test(error.message)
          ? "Uploads are not configured or you were signed out."
          : "The upload did not finish. Retry.";
      update(row.id, { phase: { name: "failed", error: message } });
      return null;
    }
  }

  async function save(row: Row, key: string, subjectId: string) {
    update(row.id, { phase: { name: "saving" } });
    const input = {
      ...resourceInputOf({
        kind,
        year: row.year,
        examLabel: row.examLabel,
        scope: row.unitNumber.trim() ? "unit" : "whole",
        unitNumber: row.unitNumber,
        title: row.title,
      }),
      subjectId,
      status: publish ? "published" : "draft",
      fileKeys: [key],
    } as Parameters<typeof createResource>[0];
    let result: ActionResult<{ id: string }>;
    try {
      result = await createResource(input);
    } catch {
      result = { ok: false, error: "Could not save. Check your connection and retry." };
    }
    if (result.ok) {
      update(row.id, { phase: { name: "saved", id: result.data.id } });
      return true;
    }
    const message = Object.values(result.fieldErrors ?? {})[0] ?? result.error;
    update(row.id, { phase: { name: "failed", error: message } });
    return false;
  }

  async function run() {
    if (runningRef.current) return;
    setProblem(null);
    const subjectId = subject?.id;
    if (!subjectId) return setProblem("Choose the subject these belong to.");
    if (unsaved.length === 0) return setProblem("Add the PDFs to upload.");
    if (withProblems.length) {
      return setProblem(
        `Fix the ${withProblems.length === 1 ? "row" : `${withProblems.length} rows`} marked in red first.`,
      );
    }

    runningRef.current = true;
    setRunning(true);
    // Up to three uploads at a time; saves follow one by one, in the table's
    // order, as each file is in. Each lands in its place in the subject's
    // list (by year or unit) whatever the order.
    const keys = new Map<string, Promise<string | null>>();
    const settle = new Map<string, (key: string | null) => void>();
    for (const row of unsaved) {
      keys.set(row.id, row.key ? Promise.resolve(row.key) : new Promise((resolve) => settle.set(row.id, resolve)));
    }
    const queue = unsaved.filter((row) => !row.key);
    const worker = async () => {
      for (let row = queue.shift(); row; row = queue.shift()) settle.get(row.id)!(await upload(row));
    };
    const uploads = Promise.all(Array.from({ length: Math.min(uploadsAtOnce, queue.length) }, worker));

    let savedNow = 0;
    for (const row of unsaved) {
      const key = await keys.get(row.id)!;
      if (key && (await save(row, key, subjectId))) savedNow++;
    }
    await uploads;
    runningRef.current = false;
    setRunning(false);

    if (savedNow === unsaved.length) {
      toast.success(`${counted(saved.length + savedNow, kind)} ${publish ? "published" : "saved as drafts"}`);
      onDone();
    } else {
      toast.error(
        `${unsaved.length - savedNow} didn't save. Fix or retry ${unsaved.length - savedNow === 1 ? "it" : "them"}.`,
      );
    }
  }

  const totalSize = unsaved.reduce((sum, row) => sum + row.file.size, 0);
  const doneCount = rows.filter((row) => row.phase.name === "saved").length;
  const submitLabel = running
    ? `Saving ${doneCount + 1} of ${rows.length}`
    : saved.length
      ? `Retry ${unsaved.length}`
      : [`Upload`, unsaved.length || null, publish ? "and publish" : "as drafts"].filter(Boolean).join(" ");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run();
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
                  done={rows.length > 0}
                  label="Files"
                  detail={
                    rows.length === 0
                      ? "None added yet"
                      : `${counted(rows.length, kind)}${unsaved.length ? ` · ${formatFileSize(totalSize)} to upload` : ""}`
                  }
                />
                <CheckRow
                  done={rows.length > 0 && withProblems.length === 0}
                  label="Details"
                  detail={
                    rows.length === 0
                      ? "Guessed from the file names"
                      : withProblems.length
                        ? `${withProblems.length} to fix`
                        : "All rows ready"
                  }
                />
              </ul>
            </AsideSection>
            {allSaved ? (
              <AsideSection label="Done">
                <p className="text-[13px] text-ink">
                  {counted(saved.length, kind)} {publish ? "published" : "saved as drafts"}.
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Each one went to its place in the subject&apos;s list (
                  {kind === "note" ? "by unit" : "newest year first"}). Change the order on the subject&apos;s page.
                </p>
                <div className="mt-4 grid gap-2">
                  <ButtonLink href={`/admin/subjects/${subject?.id}` as Route} variant="secondary" className="w-full">
                    Open the subject
                  </ButtonLink>
                  <Button variant="ghost" className="w-full" onClick={onRestart}>
                    Upload more
                  </Button>
                </div>
              </AsideSection>
            ) : (
              <>
                <AsideSection label="Publish">
                  <PublishSwitch publish={publish} onChange={setPublish} disabled={locked} count={2} />
                </AsideSection>
                <div className="grid gap-3 px-5 py-5">
                  {problem ? <Alert>{problem}</Alert> : null}
                  <Button type="submit" size="lg" pending={running} className="w-full">
                    {submitLabel}
                  </Button>
                </div>
              </>
            )}
          </>
        }
      >
        <fieldset disabled={locked} className="contents">
          <FormGroup step={1} title="Subject" description="Every file in this batch goes to this subject.">
            <div className="sm:col-span-6">
              <SubjectPicker initialSubjectId={initialSubjectId} onChange={setPicked} />
            </div>
          </FormGroup>

          <FormGroup step={2} title="What they are" description="One type per batch.">
            <ChoiceGroup
              name="kind"
              legend="Type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "question_paper", label: "Question papers", hint: "One exam per PDF" },
                { value: "note", label: "Notes", hint: "One unit or the whole subject per PDF" },
                { value: "syllabus", label: "Syllabi", hint: "One course outline per PDF" },
              ]}
              className="sm:col-span-6"
            />
          </FormGroup>
        </fieldset>

        <FormGroup
          step={3}
          title="Files"
          description={`Up to ${maxFiles} PDFs. Year, exam and unit are guessed from each file name; check them.`}
        >
          <div className="grid gap-3 sm:col-span-6">
            <BulkDropzone onAdd={add} disabled={running || allSaved} />
            {skipped ? <p className="text-[13px] text-ink-muted">{skipped}</p> : null}
          </div>
        </FormGroup>

        {rows.length ? (
          <DataTable minWidth={kind === "question_paper" ? 720 : 600} aria-label="Files to upload">
            <thead>
              <tr>
                <Th>File</Th>
                {kind !== "note" ? (
                  <Th className={kind === "syllabus" ? "w-32" : "w-28"}>
                    {kind === "syllabus" ? "Year (optional)" : "Year"}
                  </Th>
                ) : null}
                {kind === "question_paper" ? <Th className="w-36">Exam</Th> : null}
                {kind === "note" ? <Th className="w-24">Unit</Th> : null}
                <Th className="w-[24%]">Title</Th>
                <Th className="w-36">Status</Th>
                <Th className="w-10">
                  <span className="sr-only">Remove</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <BulkRow
                  key={row.id}
                  row={row}
                  kind={kind}
                  disabled={running}
                  onEdit={(field, value) => edit(row.id, field, value)}
                  onRemove={() => setRows((current) => current.filter((item) => item.id !== row.id))}
                />
              ))}
            </tbody>
          </DataTable>
        ) : null}
      </FormLayout>
    </form>
  );
}

const cellInput = cn(inputClasses, "h-8 text-[13px]");

function BulkRow({
  row,
  kind,
  disabled,
  onEdit,
  onRemove,
}: {
  row: Row;
  kind: ResourceKind;
  disabled: boolean;
  onEdit: (field: "year" | "examLabel" | "unitNumber" | "title", value: string) => void;
  onRemove: () => void;
}) {
  const done = row.phase.name === "saved";
  const busy = disabled || done || (row.phase.name !== "ready" && row.phase.name !== "failed");
  const problem = done ? null : bulkRowProblem(row, kind);
  const thisYear = new Date().getFullYear();
  const label = (what: string) => `${what} for ${row.file.name}`;

  return (
    <Tr>
      <Td className="max-w-0 py-2">
        <p className="line-clamp-2 text-[13px] leading-snug text-ink [overflow-wrap:anywhere]" title={row.file.name}>
          {row.file.name}
        </p>
        <p className="font-mono text-[11px] text-ink-muted">{formatFileSize(row.file.size)}</p>
      </Td>
      {kind !== "note" ? (
        <Td>
          <input
            aria-label={label("Year")}
            aria-invalid={Boolean(problem && /year/i.test(problem)) || undefined}
            // A paper's year can be a range ("2022-2024"), so it's text.
            {...(kind === "question_paper"
              ? { maxLength: 12, autoComplete: "off" }
              : { type: "number", inputMode: "numeric" as const, min: 1950, max: thisYear + 1 })}
            value={row.year}
            disabled={busy}
            onChange={(event) => onEdit("year", event.target.value)}
            className={cn(cellInput, "tabular font-mono")}
          />
        </Td>
      ) : null}
      {kind === "question_paper" ? (
        <Td>
          <input
            aria-label={label("Exam")}
            maxLength={80}
            value={row.examLabel}
            placeholder="Optional"
            disabled={busy}
            onChange={(event) => onEdit("examLabel", event.target.value)}
            className={cellInput}
          />
        </Td>
      ) : null}
      {kind === "note" ? (
        <Td>
          <input
            aria-label={label("Unit")}
            aria-invalid={Boolean(problem && /unit/i.test(problem)) || undefined}
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            value={row.unitNumber}
            placeholder="Whole"
            disabled={busy}
            onChange={(event) => onEdit("unitNumber", event.target.value)}
            className={cn(cellInput, "tabular font-mono")}
          />
        </Td>
      ) : null}
      <Td>
        <input
          aria-label={label("Title")}
          maxLength={200}
          value={row.title}
          placeholder={bulkDefaultTitle(row, kind) || "Title"}
          disabled={busy}
          onChange={(event) => onEdit("title", event.target.value)}
          className={cellInput}
        />
      </Td>
      <Td>
        <RowStatus phase={row.phase} problem={problem} />
      </Td>
      <Td>
        {done ? null : (
          <button
            type="button"
            aria-label={`Remove ${row.file.name}`}
            title="Remove"
            disabled={busy}
            onClick={onRemove}
            className="inline-flex size-8 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            <X size={15} />
          </button>
        )}
      </Td>
    </Tr>
  );
}

function RowStatus({ phase, problem }: { phase: Phase; problem: string | null }) {
  switch (phase.name) {
    case "saved":
      return (
        <Link
          href={`/admin/resources/${phase.id}` as Route}
          className="inline-flex items-center gap-1.5 text-[13px] text-success underline-offset-4 hover:underline"
        >
          <CheckCircle size={14} weight="fill" aria-hidden />
          Saved
        </Link>
      );
    case "uploading":
      return (
        <span className="grid gap-1" role="status">
          <span className="font-mono text-[11px] text-ink-muted">Uploading {phase.progress}%</span>
          <span className="h-px overflow-hidden bg-line-strong">
            <span
              className="block h-full bg-ink transition-[width] duration-200"
              style={{ width: `${phase.progress}%` }}
            />
          </span>
        </span>
      );
    case "uploaded":
      return <span className="text-[13px] text-ink-muted">Uploaded, waiting</span>;
    case "saving":
      return <span className="text-[13px] text-ink-muted">Saving…</span>;
    case "failed":
      return (
        <span className="inline-flex items-start gap-1.5 text-[13px] leading-snug text-danger">
          <WarningCircle size={14} className="mt-0.5 shrink-0" aria-hidden />
          {phase.error}
        </span>
      );
    default:
      return problem ? (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-danger">
          <WarningCircle size={14} aria-hidden />
          {problem}
        </span>
      ) : (
        <span className="text-[13px] text-ink-muted">Ready</span>
      );
  }
}

function BulkDropzone({ onAdd, disabled }: { onAdd: (files: FileList | null) => void; disabled: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) onAdd(event.dataTransfer.files);
      }}
      className={cn(
        "flex flex-col items-center border border-dashed px-6 py-10 text-center transition-colors duration-150",
        dragging ? "border-ink bg-sunken" : "lp-hatch border-line-strong",
        disabled && "opacity-60",
      )}
    >
      <UploadSimple size={22} className="text-ink-muted" aria-hidden />
      <p className="mt-3 text-sm text-ink">
        Drop PDFs here, or{" "}
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="font-medium underline underline-offset-4 hover:text-ink-soft"
        >
          choose files
        </button>
      </p>
      <p className="mt-1 text-[13px] text-ink-muted">One paper per PDF, up to 32 MB each</p>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        multiple
        hidden
        aria-label="Choose PDFs"
        onChange={(event) => {
          onAdd(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
