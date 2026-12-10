import type { GroupSkeleton } from "@/components/admin/skeletons";

/*
 * The admin forms' groups and fields, for their loading states
 * (FormSkeleton). Kept beside one another so a change to a form's fields
 * has one obvious place to follow here.
 */

const about = (place: string): GroupSkeleton => ({
  title: "About",
  description: `Optional. Shown ${place}.`,
  fields: [{ label: "Description", kind: "textarea" }],
});

/** universities/university-form.tsx */
export const universityForm: GroupSkeleton[] = [
  {
    title: "Name and address",
    description: "What students see, and the page's URL.",
    fields: [
      { label: "Name", span: 4 },
      { label: "Short name", span: 2, hint: "e.g. PU" },
      { label: "URL name", span: 4, hint: "Lowercase letters, numbers and hyphens" },
      { label: "Location", span: 2, hint: "City, country" },
    ],
  },
  about("at the top of the university's page"),
];

/** programs/program-form.tsx (the university's name loads with the page). */
export const programForm: GroupSkeleton[] = [
  {
    title: "Program",
    fields: [
      { label: "Name", span: 4 },
      { label: "Short name", span: 2, hint: "e.g. BCA" },
      { label: "URL name", span: 4, hint: "Lowercase letters, numbers and hyphens" },
      { label: "Level", span: 2 },
    ],
  },
  {
    title: "Exams",
    description: "Decides how subjects are grouped: by semester or by year.",
    fields: [
      {
        label: "Exam system",
        span: 4,
        kind: "choice",
        options: [
          { label: "Semester-wise", hint: "Exams every six months" },
          { label: "Yearly", hint: "One exam a year" },
        ],
      },
      { label: "Number of terms", span: 2, hint: "Semesters or years, 1 to 12" },
    ],
  },
  about("at the top of the program's page"),
];

/** subjects/subject-form.tsx, in a program (a class's subjects have no term). */
export function subjectForm(inProgram: boolean): GroupSkeleton[] {
  return [
    {
      title: "Subject",
      description: "As printed on the exam papers.",
      fields: [
        { label: "Name", span: 4 },
        { label: "Code", span: 2, hint: "Optional, e.g. CMP 214" },
        { label: "URL name", span: 4, hint: "Lowercase letters, numbers and hyphens" },
        ...(inProgram ? [{ label: "Semester", span: 2 as const }] : []),
      ],
    },
    about("on the subject's page"),
  ];
}

/** classes/class-form.tsx */
export const classForm: GroupSkeleton[] = [
  {
    title: "Class",
    description: "e.g. Class 10 (SEE).",
    fields: [
      { label: "Name", span: 4 },
      { label: "Grade", span: 2, hint: "1 to 12, one class each" },
      { label: "URL name", span: 4, hint: "Lowercase letters, numbers and hyphens" },
    ],
  },
  about("at the top of the class's page"),
];

/** resources/resource-fields.tsx (a question paper, the most common kind), numbered from `firstStep`. */
export function resourceFields(firstStep?: number): GroupSkeleton[] {
  return [
    {
      title: "What it is",
      step: firstStep,
      description:
        "A question paper is filed by exam year; a note covers the whole subject or one unit; a syllabus is the course outline.",
      fields: [
        {
          label: "Type",
          kind: "choice",
          options: [
            { label: "Question paper", hint: "A past exam, by year" },
            { label: "Note", hint: "Whole subject or one unit" },
            { label: "Syllabus", hint: "The course outline" },
          ],
        },
        { label: "Exam year", span: 2 },
        { label: "Exam", span: 4, hint: "Optional, e.g. Fall regular or Back" },
      ],
    },
    {
      title: "Title and description",
      step: firstStep ? firstStep + 1 : undefined,
      description: "Leave the title empty to use the suggested one.",
      fields: [
        { label: "Title", hint: "Suggested once the year is in" },
        { label: "Description", kind: "textarea", hint: "Optional" },
      ],
    },
  ];
}

/** resources/new/upload-form.tsx: the subject, what it is, the files. */
export const uploadForm: GroupSkeleton[] = [
  {
    title: "Subject",
    step: 1,
    description: "Search by name, code, program or semester.",
    fields: [{ label: "Find the subject" }, { label: "recently uploaded to", kind: "list" }],
  },
  ...resourceFields(2),
  {
    title: "Files",
    step: 4,
    description: "One PDF, or page images in reading order.",
    fields: [
      {
        label: "Drop a PDF or page images here, or choose files",
        kind: "drop",
        hint: "One PDF up to 32 MB, or up to 30 JPG, PNG or WebP images (8 MB each)",
      },
    ],
  },
];

export const bulkUploadForm: GroupSkeleton[] = [
  {
    title: "Subject",
    step: 1,
    description: "Every file in this batch goes to this subject.",
    fields: [{ label: "Find the subject" }, { label: "recently uploaded to", kind: "list" }],
  },
  {
    title: "What they are",
    step: 2,
    description: "One type per batch.",
    fields: [
      {
        label: "Type",
        kind: "choice",
        options: [
          { label: "Question papers", hint: "One exam per PDF" },
          { label: "Notes", hint: "One unit or the whole subject per PDF" },
          { label: "Syllabi", hint: "One course outline per PDF" },
        ],
      },
    ],
  },
  {
    title: "Files",
    step: 3,
    description: "Up to 20 PDFs. Year, exam and unit are guessed from each file name; check them.",
    fields: [{ label: "Drop PDFs here, or choose files", kind: "drop", hint: "One paper per PDF, up to 32 MB each" }],
  },
];
