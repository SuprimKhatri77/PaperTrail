"use client";

import { ImageSquare, Plus, Trash } from "@phosphor-icons/react";
import { useId, useState } from "react";

import { FormGroup } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { PreviewImages } from "@/lib/project-docs/html";
import {
  isUniversityLogo,
  type LogoSource,
  logoSourceOf,
  type UniversityLogo,
  universityLogos,
} from "@/lib/project-docs/logos";
import { type DocKind, type Details, newStudent, type Student } from "@/lib/project-docs/model";
import { type UniversityKey, universityOf } from "@/lib/project-docs/universities";
import { FormatMenu } from "./format-picker";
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
  onSwitchFormat,
}: {
  kind: DocKind;
  details: Details;
  images: PreviewImages;
  onChange: (details: Details) => void;
  /** Stores the image and sets it as the cover logo (throws with a message for the student). */
  onPickLogo: (file: File) => Promise<void>;
  /** Same for the report's letterhead. */
  onPickLetterhead: (file: File) => Promise<void>;
  /** Moves the document to another university's or program's format (picked from FormatMenu). */
  onSwitchFormat: (to: UniversityKey) => void;
}) {
  const ids = useFieldIds();
  const report = kind === "report";
  const internship = kind === "internship";
  // The internship report is one student's.
  const studentsAtMost = internship ? 1 : maxStudents;
  const set = <Key extends keyof Details>(key: Key, value: Details[Key]) => onChange({ ...details, [key]: value });
  const setStudent = (id: string, patch: Partial<Student>) =>
    set(
      "students",
      details.students.map((student) => (student.id === id ? { ...student, ...patch } : student)),
    );
  const logo = details.logoId ? images.get(details.logoId) : undefined;
  const letterhead = details.letterheadId ? images.get(details.letterheadId) : undefined;
  const university = universityOf(details);
  // Tribhuvan University's cover heads with the university and faculty, and its letters need no letterhead.
  const tribhuvan = university.layout.pages === "tribhuvan";

  const text = (
    key: Exclude<keyof Details, "university" | "students" | "logoId" | "logoSource" | "letterheadId">,
    label: string,
    span: string,
    hint?: string,
  ) => (
    <Field label={label} htmlFor={ids(key)} hint={hint} className={span}>
      <Input
        id={ids(key)}
        data-field={key}
        value={details[key]}
        onChange={(event) => set(key, event.target.value)}
        autoComplete="off"
      />
    </Field>
  );

  // The university comes with the format the document is written in, so it isn't typed: it's changed with the format.
  const universityField = (
    <Field
      label="University"
      htmlFor={ids("university")}
      hint={`The format these pages follow: ${university.short} ${university.programme}.`}
      action={
        <FormatMenu
          current={details.university}
          kind={kind}
          onSwitch={onSwitchFormat}
          align="end"
          trigger={
            <button
              type="button"
              aria-label={`Change the format (${university.short} ${university.programme})`}
              className="text-ink-muted underline underline-offset-4 transition-colors hover:text-ink"
            >
              Change
            </button>
          }
        />
      }
      className="sm:col-span-3"
    >
      <Input id={ids("university")} value={university.name} readOnly className="text-ink-muted" />
    </Field>
  );

  const logoFields = (
    <>
      <LogoChoice
        emblem={university.logo}
        source={logoSourceOf(details)}
        ownLogo={logo}
        onChange={(logoSource) => set("logoSource", logoSource)}
      />
      {logoSourceOf(details) === "own" ? (
        <ImagePicker
          label="College logo"
          hint="Shown in the middle of the cover. A PNG with a clear background looks best."
          removeLabel="Remove logo"
          image={logo}
          onPick={onPickLogo}
          onRemove={() => set("logoId", null)}
        />
      ) : null}
    </>
  );

  const studentsGroup = (
    <FormGroup
      title={internship ? "Student" : "Students"}
      description={
        internship
          ? "On the cover, and under your acknowledgement. The Symbol No. is your exam symbol number."
          : `Up to ${maxStudents}, in any order: the pages list them A to Z by name.${report && !tribhuvan ? " The Exam Roll No. is printed under each signature on the declaration." : ""}`
      }
    >
      {details.students.slice(0, studentsAtMost).map((student, index) => (
        <div
          key={student.id}
          className="grid gap-x-6 gap-y-5 sm:col-span-6 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)_auto]"
        >
          <Field label={`Student ${index + 1} name`} htmlFor={ids(`name-${student.id}`)}>
            <Input
              id={ids(`name-${student.id}`)}
              data-field="name"
              value={student.name}
              onChange={(event) => setStudent(student.id, { name: event.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label={`${university.short} Reg. No.`} htmlFor={ids(`reg-${student.id}`)}>
            <Input
              id={ids(`reg-${student.id}`)}
              value={student.regNo}
              onChange={(event) => setStudent(student.id, { regNo: event.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label={internship ? "Symbol No." : "Exam Roll No."} htmlFor={ids(`roll-${student.id}`)}>
            <Input
              id={ids(`roll-${student.id}`)}
              data-field="rollNo"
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
            onClick={() =>
              set(
                "students",
                details.students.filter((item) => item.id !== student.id),
              )
            }
            className="grid size-8 place-items-center self-end text-ink-muted transition-colors hover:text-danger disabled:opacity-30"
          >
            <Trash size={14} aria-hidden />
          </button>
        </div>
      ))}
      {details.students.length < studentsAtMost ? (
        <div className="sm:col-span-6">
          <Button variant="secondary" size="sm" onClick={() => set("students", [...details.students, newStudent()])}>
            <Plus size={14} aria-hidden /> Add a student
          </Button>
        </div>
      ) : null}
    </FormGroup>
  );

  // Pokhara University's internship report: its cover names the role and the organization, its recommendations the
  // mentor and the supervisor. No approval pages, so no head of department or letterhead.
  if (internship) {
    return (
      <>
        <FormGroup title="Internship" description="On the cover, the recommendations and each week's log.">
          {text(
            "role",
            "Role or position",
            "sm:col-span-3",
            "As on the cover: AN INTERNSHIP REPORT AS “…”, e.g. Web Application Backend Developer",
          )}
          {text("organization", "Organization", "sm:col-span-3", "Where you interned, e.g. Reyansh Infosys")}
          {text(
            "title",
            "Project",
            "sm:col-span-6",
            "What you worked on there, e.g. an online bookstore; printed on the recommendations and the weekly log",
          )}
          {text("place", "Place", "sm:col-span-3", "Above the date on the cover, e.g. Butwal")}
          {text("date", "Date", "sm:col-span-3", "e.g. September 2025")}
        </FormGroup>

        <FormGroup title="College and university">
          {universityField}
          {text("faculty", "Faculty", "sm:col-span-3", "e.g. Faculty of Science and Technology")}
          {text("college", "College", "sm:col-span-6", "e.g. Crimson College of Technology")}
          {text("fulfillment", "Fulfilment line", "sm:col-span-4")}
          {text("degree", "Degree", "sm:col-span-2")}
          {logoFields}
        </FormGroup>

        <FormGroup
          title="Mentor and supervisor"
          description="Each signs a recommendation: the mentor at the organization, the supervisor at your college."
        >
          {text("mentor", "Mentor's name", "sm:col-span-3", "e.g. Mr. Ram Sharma")}
          {text("mentorDesignation", "Mentor's designation", "sm:col-span-3", "e.g. Managing Director")}
          {text("supervisor", "Supervisor", "sm:col-span-3", "e.g. Ms. Sita Thapa")}
          {text(
            "supervisorDepartment",
            "Supervisor's department",
            "sm:col-span-3",
            "e.g. Department of Information Technology",
          )}
        </FormGroup>

        {studentsGroup}
      </>
    );
  }

  return (
    <>
      <FormGroup title="Project" description="On the cover, exactly as typed.">
        {text(
          "title",
          "Project title",
          "sm:col-span-6",
          "Printed in quotes, e.g. QueueUp - Multi-Tenant Digital Queue Management Platform",
        )}
        {tribhuvan
          ? text("documentLabel", "Line under the title", "sm:col-span-3", "e.g. A PROJECT REPORT")
          : report
            ? null
            : text("documentLabel", "Line above the title", "sm:col-span-3")}
        {text("date", "Date", "sm:col-span-3", "e.g. July, 2026")}
      </FormGroup>

      <FormGroup title="College and university">
        {tribhuvan ? (
          <>
            {universityField}
            {text("faculty", "Faculty", "sm:col-span-3", "e.g. Faculty of Humanities and Social Science")}
            {text("college", "College", "sm:col-span-3", "e.g. Sample Campus")}
            {text("collegeAddress", "College address", "sm:col-span-3", "e.g. Kirtipur, Kathmandu")}
            {text(
              "department",
              "Submitted to",
              "sm:col-span-6",
              "The department, e.g. Department of Computer Application",
            )}
          </>
        ) : report ? (
          <>
            {universityField}
            {text("faculty", "Faculty", "sm:col-span-3", "e.g. Faculty of Science and Technology")}
            {text("college", "College", "sm:col-span-6", "e.g. Crimson College of Technology")}
          </>
        ) : (
          <>
            {text("college", "College", "sm:col-span-3", "e.g. Crimson College of Technology")}
            {text("collegeAddress", "College address", "sm:col-span-3", "e.g. Butwal-11, Devinagar")}
            {universityField}
            {text("department", "Department", "sm:col-span-3")}
            {text("submittedTo", "Submitted to", "sm:col-span-6", "Usually the college or the department")}
          </>
        )}
        {text("fulfillment", "Fulfilment line", "sm:col-span-4")}
        {text(
          "degree",
          "Degree",
          "sm:col-span-2",
          report ? `Also in the ${tribhuvan ? "letters" : "Supervisor Acceptance"}` : undefined,
        )}
        {logoFields}
      </FormGroup>

      {tribhuvan && !report ? (
        <FormGroup title="Supervision" description="Printed at the foot of the cover once filled in.">
          {text("supervisor", "Supervisor", "sm:col-span-6", "e.g. Mr. Ram Sharma")}
        </FormGroup>
      ) : null}

      {report && tribhuvan ? (
        <FormGroup
          title="Supervision"
          description="Printed on the cover, the Supervisor's Recommendation and the Letter of Approval."
        >
          {text("supervisor", "Supervisor", "sm:col-span-3", "e.g. Mr. Ram Sharma")}
          {text("supervisorDesignation", "Supervisor's academic designation", "sm:col-span-3", "e.g. Lecturer")}
          {text("supervisorDepartment", "Supervisor's department", "sm:col-span-6")}
          {text("hod", "Head of Department / Coordinator", "sm:col-span-3")}
          {text("hodDesignation", "Head's academic designation", "sm:col-span-3", "e.g. Associate Professor")}
        </FormGroup>
      ) : null}

      {report && !tribhuvan ? (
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

      {studentsGroup}
    </>
  );
}

/**
 * Which logo the cover prints: the university's emblem (built in), the college's own image, or none. A draft
 * still on another university's emblem (picked before the writer had formats) keeps it on offer.
 */
function LogoChoice({
  emblem,
  source,
  ownLogo,
  onChange,
}: {
  emblem: UniversityLogo;
  source: LogoSource;
  ownLogo: { url: string } | undefined;
  onChange: (source: LogoSource) => void;
}) {
  const name = useId();
  const emblems = isUniversityLogo(source) && source !== emblem ? [emblem, source] : [emblem];
  const options: { value: LogoSource; label: string; image?: string }[] = [
    ...emblems.map((value) => ({ value, label: universityLogos[value].name, image: universityLogos[value].url })),
    { value: "own", label: "Your own", image: ownLogo?.url },
    { value: "none", label: "No logo" },
  ];
  return (
    <fieldset className="grid gap-2 sm:col-span-6">
      <legend className="mb-2 text-[13px] font-medium text-ink">Logo on the cover</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {options.map((option) => (
          <label
            key={option.value}
            className="group/logo relative grid cursor-pointer justify-items-center gap-1.5 border border-line bg-paper px-2 py-2.5 text-center text-xs text-ink-muted transition-colors hover:border-ink/40 has-checked:border-ink has-checked:text-ink has-focus-visible:ring-2 has-focus-visible:ring-ink/30"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={source === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="grid size-12 place-items-center">
              {option.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small static file or a local object URL
                <img src={option.image} alt="" className="max-h-12 max-w-12 object-contain" />
              ) : option.value === "own" ? (
                <ImageSquare size={22} aria-hidden />
              ) : (
                <span aria-hidden className="h-px w-6 bg-line-strong" />
              )}
            </span>
            <span className="leading-tight">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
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
          <button
            type="button"
            onClick={onRemove}
            className="w-fit text-xs text-ink-muted underline underline-offset-4 hover:text-danger"
          >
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
