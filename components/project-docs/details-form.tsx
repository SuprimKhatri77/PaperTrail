"use client";

import { ImageSquare, Plus, Trash } from "@phosphor-icons/react";
import { useState } from "react";

import { FormGroup } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { PreviewImages } from "@/lib/project-docs/html";
import { type DocKind, type Details, newStudent, type Student } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

/** Most teams are 3–4; the guidelines cap them at 5. */
const maxStudents = 5;

/** The cover page: what's typed once and printed in its place. */
export function DetailsForm({
  kind,
  details,
  images,
  onChange,
  onPickLogo,
  onPickLetterhead,
}: {
  kind: DocKind;
  details: Details;
  images: PreviewImages;
  onChange: (details: Details) => void;
  /** Stores the image and sets it as the cover logo (throws with a message for the student). */
  onPickLogo: (file: File) => Promise<void>;
  /** Same for the report's letterhead. */
  onPickLetterhead: (file: File) => Promise<void>;
}) {
  const ids = useFieldIds();
  const report = kind === "report";
  const set = <Key extends keyof Details>(key: Key, value: Details[Key]) => onChange({ ...details, [key]: value });
  const setStudent = (id: string, patch: Partial<Student>) =>
    set(
      "students",
      details.students.map((student) => (student.id === id ? { ...student, ...patch } : student)),
    );
  const logo = details.logoId ? images.get(details.logoId) : undefined;
  const letterhead = details.letterheadId ? images.get(details.letterheadId) : undefined;

  const text = (key: Exclude<keyof Details, "students" | "logoId" | "letterheadId">, label: string, span: string, hint?: string) => (
    <Field label={label} htmlFor={ids(key)} hint={hint} className={span}>
      <Input id={ids(key)} value={details[key]} onChange={(event) => set(key, event.target.value)} autoComplete="off" />
    </Field>
  );

  return (
    <>
      <FormGroup title="Project" description="On the cover, exactly as typed.">
        {text("title", "Project title", "sm:col-span-6", "Printed in quotes, e.g. QueueUp - Multi-Tenant Digital Queue Management Platform")}
        {report ? null : text("documentLabel", "Line above the title", "sm:col-span-3")}
        {text("date", "Date", "sm:col-span-3", "e.g. July, 2026")}
      </FormGroup>

      <FormGroup title="College and university">
        {report ? (
          <>
            {text("university", "University", "sm:col-span-3")}
            {text("faculty", "Faculty", "sm:col-span-3", "e.g. Faculty of Science and Technology")}
            {text("college", "College", "sm:col-span-6", "e.g. Crimson College of Technology")}
          </>
        ) : (
          <>
            {text("college", "College", "sm:col-span-3", "e.g. Crimson College of Technology")}
            {text("collegeAddress", "College address", "sm:col-span-3", "e.g. Butwal-11, Devinagar")}
            {text("university", "University", "sm:col-span-3")}
            {text("department", "Department", "sm:col-span-3")}
            {text("submittedTo", "Submitted to", "sm:col-span-6", "Usually the college or the department")}
          </>
        )}
        {text("fulfillment", "Fulfilment line", "sm:col-span-4")}
        {text("degree", "Degree", "sm:col-span-2", report ? "Also in the Supervisor Acceptance" : undefined)}
        <ImagePicker
          label="College logo"
          hint="Shown in the middle of the cover. A PNG with a clear background looks best."
          removeLabel="Remove logo"
          image={logo}
          onPick={onPickLogo}
          onRemove={() => set("logoId", null)}
        />
      </FormGroup>

      {report ? (
        <FormGroup title="Supervision" description="Printed on the letter of approval and the declaration pages.">
          {text("supervisor", "Supervisor", "sm:col-span-3", "e.g. Mr. Ram Sharma")}
          {text("supervisorDepartment", "Supervisor's department", "sm:col-span-3")}
          {text("hod", "Head of Department", "sm:col-span-6")}
          <ImagePicker
            label="College letterhead"
            hint="Printed at the top of the Letter of Approval; leave it out if you print that page on letterhead paper."
            removeLabel="Remove letterhead"
            image={letterhead}
            wide
            onPick={onPickLetterhead}
            onRemove={() => set("letterheadId", null)}
          />
        </FormGroup>
      ) : null}

      <FormGroup
        title="Students"
        description={`Up to ${maxStudents}, in the order they're printed.${report ? " The Exam Roll No. is printed under each signature on the declaration." : ""}`}
      >
        {details.students.map((student, index) => (
          <div key={student.id} className="grid gap-x-6 gap-y-5 sm:col-span-6 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)_auto]">
            <Field label={`Student ${index + 1} name`} htmlFor={ids(`name-${student.id}`)}>
              <Input
                id={ids(`name-${student.id}`)}
                value={student.name}
                onChange={(event) => setStudent(student.id, { name: event.target.value })}
                autoComplete="off"
              />
            </Field>
            <Field label="PU Reg. No." htmlFor={ids(`reg-${student.id}`)}>
              <Input
                id={ids(`reg-${student.id}`)}
                value={student.regNo}
                onChange={(event) => setStudent(student.id, { regNo: event.target.value })}
                autoComplete="off"
              />
            </Field>
            <Field label="Exam Roll No." htmlFor={ids(`roll-${student.id}`)}>
              <Input
                id={ids(`roll-${student.id}`)}
                value={student.rollNo}
                onChange={(event) => setStudent(student.id, { rollNo: event.target.value })}
                inputMode="numeric"
                autoComplete="off"
              />
            </Field>
            <button
              type="button"
              aria-label={`Remove student ${index + 1}`}
              disabled={details.students.length === 1}
              onClick={() => set("students", details.students.filter((item) => item.id !== student.id))}
              className="grid size-8 place-items-center self-end text-ink-muted transition-colors hover:text-danger disabled:opacity-30"
            >
              <Trash size={14} aria-hidden />
            </button>
          </div>
        ))}
        {details.students.length < maxStudents ? (
          <div className="sm:col-span-6">
            <Button variant="secondary" size="sm" onClick={() => set("students", [...details.students, newStudent()])}>
              <Plus size={14} aria-hidden /> Add a student
            </Button>
          </div>
        ) : null}
      </FormGroup>
    </>
  );
}

/** A square drop-in picker for an image kept with the document (logo, letterhead). */
function ImagePicker({
  label,
  hint,
  removeLabel,
  image,
  wide,
  onPick,
  onRemove,
}: {
  label: string;
  hint: string;
  removeLabel: string;
  image: { url: string } | undefined;
  /** A letterhead is a wide strip, not a square. */
  wide?: boolean;
  onPick: (file: File) => Promise<void>;
  onRemove: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-4 sm:col-span-6">
      <label
        className={cn(
          "relative grid shrink-0 cursor-pointer place-items-center overflow-hidden border border-dashed border-line-strong bg-paper text-ink-muted transition-colors hover:border-ink/50",
          wide ? "h-20 w-40" : "size-20",
        )}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL
          <img src={image.url} alt={label} className="size-full object-contain p-1" />
        ) : (
          <ImageSquare size={22} aria-hidden />
        )}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={label}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setError(null);
            try {
              await onPick(file);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "Couldn't add that image.");
            }
          }}
        />
      </label>
      <div className="grid gap-1 text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-ink-muted">{hint}</span>
        {image ? (
          <button type="button" onClick={onRemove} className="w-fit text-xs text-ink-muted underline underline-offset-4 hover:text-danger">
            {removeLabel}
          </button>
        ) : null}
        {error ? (
          <span className="text-xs text-danger" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}
