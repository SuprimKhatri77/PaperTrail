import { plainText, type Run } from "./markup";
import { type Details, type ProjectDoc, studentsInOrder } from "./model";
import { type Layout, layoutOf, universityOf } from "./universities";

/*
 * The report's fixed front pages, filled from the cover details: Pokhara
 * University's (Student Declaration, Supervisor Acceptance, Letter of
 * Approval) worded as in the approved report, Tribhuvan University's
 * (Supervisor's Recommendation, Letter of Approval) as its specimens. Both the preview (html.ts) and the Word file
 * (docx.ts) print these runs, so the two say the same thing. A detail that
 * is still empty prints as a grey "[Supervisor's name]" so a half-filled
 * sentence is easy to spot, and the gaps list asks for it too.
 */

/** A run of fixed text; `blank` marks a placeholder for a detail not filled in yet. */
export type FixedRun = Run & { blank?: boolean };

const plain = (text: string): FixedRun => ({ text, bold: false, italic: false });
const bold = (text: string, italic = false): FixedRun => ({ text, bold: true, italic });
const blank = (label: string): FixedRun => ({ text: `[${label}]`, bold: false, italic: false, blank: true });

/** A detail as a run, or its placeholder while it's empty. */
function value(text: string, label: string, style: (text: string) => FixedRun = plain) {
  const trimmed = text.trim();
  return trimmed ? style(trimmed) : blank(label);
}

/** Titles of the report's front pages; the contents lists them too. Each format orders its own (universities.ts). */
export const frontTitles = {
  mentorRecommendation: "Mentor's Recommendation",
  supervisorRecommendation: "Supervisor Recommendation",
  declaration: "Student Declaration",
  acceptance: "Supervisor Acceptance",
  recommendation: "Supervisor's Recommendation",
  approval: "Letter of Approval",
  acknowledgement: "Acknowledgement",
  abstract: "Abstract",
  abbreviations: "List of Abbreviations",
  figures: "Table of Figures",
  tables: "List of Tables",
  contents: "Table of Contents",
} as const;

export type FrontPage = keyof typeof frontTitles;

/** A front page's title in a layout: its own, where the format titles it otherwise. */
export function frontTitleOf(layout: Layout, page: FrontPage): string {
  return layout.frontTitles?.[page] ?? frontTitles[page];
}

/**
 * Front pages printed without a page number, before the numbered ones (the internship report's recommendations: the
 * sample numbers its pages from the acknowledgement). Nor does the contents list them.
 */
export const unnumberedFrontPages: readonly FrontPage[] = ["mentorRecommendation", "supervisorRecommendation"];

/** Students with a name, A to Z (the cover's order). */
export function namedStudents(details: Details) {
  return studentsInOrder(details.students).filter((student) => student.name.trim());
}

function titleRun(details: Details, italic: boolean) {
  const title = plainText(details.title).trim();
  return title ? bold(`"${title}"`, italic) : blank("Project title");
}

/** "A", "A and B", "A, B and C", with each name bold. */
function namesRuns(names: string[]): FixedRun[] {
  if (names.length === 0) return [blank("Students' names")];
  return names.flatMap((name, index) => {
    const separator = index === 0 ? [] : [plain(index === names.length - 1 ? " and " : ", ")];
    return [...separator, bold(name)];
  });
}

export function declarationRuns(details: Details): FixedRun[] {
  const single = namedStudents(details).length === 1;
  const college = details.college.trim();
  return [
    plain(`${single ? "I" : "We"} hereby declare that the project entitled `),
    titleRun(details, true),
    plain(" submitted to the "),
    value(details.supervisorDepartment, "Department"),
    plain(college ? `, ${college}, ` : ", "),
    ...(college ? [] : [blank("College"), plain(", ")]),
    plain(`is an original work carried out by ${single ? "me" : "us"} under the supervision of `),
    value(details.supervisor, "Supervisor's name", (text) => bold(text)),
    plain(", and has not been submitted elsewhere for the award of any other degree."),
  ];
}

/** Two paragraphs. */
export function acceptanceRuns(details: Details): FixedRun[][] {
  const names = namedStudents(details).map((student) => student.name.trim());
  return [
    [
      plain("This is to certify that the project report entitled "),
      titleRun(details, true),
      plain(" submitted by "),
      ...namesRuns(names),
      plain(" has been carried out under my supervision."),
    ],
    [
      plain(
        `The work embodies the results of the ${names.length === 1 ? "candidate's" : "candidates'"} own research and is satisfactory for submission towards the partial fulfilment of the requirements for the degree of `,
      ),
      value(details.degree, "Degree"),
      plain("."),
    ],
  ];
}

export function approvalRuns(details: Details): FixedRun[] {
  const students = namedStudents(details).map((student) => {
    const numbers = [
      student.regNo.trim() && `${universityOf(details).short} Reg. No.: ${student.regNo.trim()}`,
      student.rollNo.trim() && `Exam Roll No.: ${student.rollNo.trim()}`,
    ].filter(Boolean);
    return `${student.name.trim().toUpperCase()}${numbers.length ? `: ${numbers.join(", ")}` : ""}`;
  });
  return [
    plain("Certified that this project report "),
    titleRun(details, false),
    plain(" is the bonafide work of "),
    ...(students.length ? [plain(`"${students.join(", ")}"`)] : [blank("Students' names and numbers")]),
    plain(" who carried out the project work under my supervision."),
  ];
}

/*
 * Pokhara University's internship report, worded as its 2082 sample: the
 * organization's mentor and the college's supervisor each recommend the
 * report for evaluation.
 */

/** "[the student]" entitled "[title]" at [organization]: what both recommendations name. */
function internshipNamed(details: Details): FixedRun[] {
  const organization = details.organization.trim();
  return [
    ...namesRuns(namedStudents(details).map((student) => student.name.trim())),
    plain(" entitled "),
    titleRun(details, false),
    plain(" at "),
    organization ? bold(organization) : blank("Organization"),
  ];
}

export function mentorRecommendationRuns(details: Details): FixedRun[] {
  return [
    plain("I hereby recommend that this internship report prepared under my mentorship by "),
    ...internshipNamed(details),
    plain(" in partial fulfillment of the requirements for the degree of "),
    value(details.degree, "Degree"),
    plain(" be processed for the evaluation."),
  ];
}

export function supervisorRecommendationRuns(details: Details): FixedRun[] {
  return [
    plain("I hereby recommend that this internship report prepared under my supervision by "),
    ...internshipNamed(details),
    plain(" in partial fulfillment of the requirements for the degree of "),
    value(details.degree, "Degree"),
    plain(" be processed for the evaluation."),
  ];
}

/** The mentor's signature: name, designation, organization. */
export function mentorSignature(details: Details): Signature {
  return [
    value(details.mentor, "Mentor's name"),
    value(details.mentorDesignation, "Mentor's designation"),
    value(details.organization, "Organization"),
  ];
}

/** The supervisor's signature on the internship report: name, "Supervisor", department, college. */
export function internshipSupervisorSignature(details: Details): Signature {
  return [
    value(details.supervisor, "Supervisor's name"),
    plain("Supervisor"),
    value(details.supervisorDepartment, "Department"),
    value(details.college, "College"),
  ];
}

/** Under the internship report's acknowledgement: the student's name and symbol (roll) number. */
export function acknowledgementSignature(details: Details): Signature {
  const [student] = namedStudents(details);
  return [
    student ? plain(`Name: ${student.name.trim()}`) : blank("Student's name"),
    plain(`Roll No: ${student?.rollNo.trim() ?? ""}`),
  ];
}

/** The weekly log's lines above each week's lists: the intern's, the project's and the organization's names. */
export function weekLogNames(details: Details): FixedRun[][] {
  const [student] = namedStudents(details);
  const title = plainText(details.title).trim();
  return [
    [bold("Name: "), student ? plain(student.name.trim()) : blank("Student's name")],
    [bold("Project: "), title ? plain(title) : blank("Project title")],
    [bold("Company: "), value(details.organization, "Organization")],
  ];
}

/**
 * The cover's fulfilment line, broken before a closing "for the Degree of"
 * the way the approved report's cover prints it (otherwise "of" ends up
 * alone on the second line). Any other wording stays one line.
 */
export function fulfillmentLines(text: string): string[] {
  const trimmed = text.trim();
  const match = /^(.+?)\s+(for the degree of:?)$/i.exec(trimmed);
  return match ? [match[1], match[2]] : trimmed ? [trimmed] : [];
}

/** A signature: the line, then the lines under it (name, role, department). */
export type Signature = FixedRun[];

/** One per named student under the declaration: name, then "Roll No: …". */
export function declarationSignatures(details: Details): Signature[] {
  const students = namedStudents(details);
  if (students.length === 0) return [[blank("Student's name"), plain("Roll No: ")]];
  return students.map((student) => [plain(student.name.trim()), plain(`Roll No: ${student.rollNo.trim()}`)]);
}

/** The supervisor log's lines above its table: the supervisor's name, then the project's in quotes. */
export function supervisorLogNames(details: Details): FixedRun[][] {
  const title = plainText(details.title).trim();
  return [
    [bold("Name of supervisor: "), value(details.supervisor, "Supervisor's name")],
    [bold("Name of Project: "), title ? plain(`"${title}"`) : blank("Project title")],
  ];
}

/** Under the supervisor log, one per named student: name, then "Roll No: (…)". */
export function supervisorLogSignatures(details: Details): Signature[] {
  const students = namedStudents(details);
  if (students.length === 0) return [[blank("Student's name"), plain("Roll No: ")]];
  return students.map((student) => {
    const roll = student.rollNo.trim();
    return [plain(student.name.trim()), plain(`Roll No: ${roll ? `(${roll})` : ""}`)];
  });
}

export function supervisorSignature(details: Details, withRole: boolean): Signature {
  return [
    value(details.supervisor, "Supervisor's name"),
    ...(withRole ? [plain("Supervisor")] : []),
    value(details.supervisorDepartment, "Department"),
  ];
}

export function hodSignature(details: Details): Signature {
  return [
    value(details.hod, "Head of Department's name"),
    plain(universityOf(details).hodRole),
    value(details.supervisorDepartment, "Department"),
  ];
}

/*
 * Tribhuvan University's letters, worded as its specimens: each under the
 * university's, the faculty's and the college's names, the students' names
 * in capitals.
 */

/** The lines heading each letter: the university, the faculty and the college. */
export function letterHeading(details: Details): FixedRun[] {
  return [
    bold(universityOf(details).name),
    value(details.faculty, "Faculty", (text) => bold(text)),
    value(details.college, "College", (text) => bold(text)),
  ];
}

function capitalNames(details: Details) {
  return namesRuns(namedStudents(details).map((student) => student.name.trim().toUpperCase()));
}

export function recommendationRuns(details: Details): FixedRun[] {
  return [
    plain("I hereby recommend that this project prepared under my supervision by "),
    ...capitalNames(details),
    plain(" entitled "),
    titleRun(details, false),
    plain(" in partial fulfillment of the requirements for the degree of "),
    value(details.degree, "Degree"),
    plain(" is recommended for the final evaluation."),
  ];
}

export function evaluatedRuns(details: Details): FixedRun[] {
  return [
    plain("This is to certify that this project prepared by "),
    ...capitalNames(details),
    plain(" entitled "),
    titleRun(details, false),
    plain(" in partial fulfillment of the requirements for the degree of "),
    value(details.degree, "Degree"),
    plain(
      " has been evaluated. In our opinion it is satisfactory in the scope and quality as a project for the required degree.",
    ),
  ];
}

/** The college with its address, as the specimens close each signature. */
function collegeLine(details: Details) {
  const college = details.college.trim();
  const address = details.collegeAddress.trim();
  return college ? plain(address ? `${college}, ${address}` : college) : blank("College");
}

/*
 * Tribhuvan University's signatures, as its specimens sign them: the name,
 * the role, the academic designation, the department, then the college.
 */

/** The supervisor's signature on Tribhuvan University's letters. */
export function recommendingSignature(details: Details): Signature {
  return [
    value(details.supervisor, "Supervisor's name"),
    plain("Supervisor"),
    value(details.supervisorDesignation, "Academic designation"),
    value(details.supervisorDepartment, "Department"),
    collegeLine(details),
  ];
}

/** The four who sign Tribhuvan University's letter of approval, two to a row. */
export function approvingSignatures(details: Details): Signature[] {
  return [
    recommendingSignature(details),
    [
      value(details.hod, "Head of Department's name"),
      plain(universityOf(details).hodRole),
      value(details.hodDesignation, "Academic designation"),
      value(details.supervisorDepartment, "Department"),
      collegeLine(details),
    ],
    [plain("Internal Examiner")],
    [plain("External Examiner")],
  ];
}

export type Abbreviation = { short: string; full: string };

/**
 * The list of abbreviations, one per line: "API: Application Programming
 * Interface", or with a tab, " - ", " – " or " = " between the two (what a
 * pasted Word table or list gives). A line without any of these splits at
 * its first space.
 */
/** "UI", "IoT", "SaaS", "3NF", "/" or "&": what a short form is made of. */
function isAbbreviationToken(token: string) {
  return token === "/" || token === "&" || (token.match(/[A-Z]/g)?.length ?? 0) >= 2 || /^\d+[A-Z]/.test(token);
}

/** Without a separator, the short form is the leading run of abbreviation-like words ("UI / UX User Interface"). */
function splitAtAbbreviationRun(line: string): [string, string] | null {
  const tokens = line.split(/\s+/);
  let count = 0;
  // The first word can be mixed case (IoT, SaaS); after it only capitals, digits, "/" or "&" go on ("UI / UX"), so the
  // meaning's own capitals ("HTML HyperText …") stay with the meaning.
  while (
    count < tokens.length - 1 &&
    (count === 0 ? isAbbreviationToken(tokens[0]) : /^(?:[/&]|[A-Z0-9]*[A-Z][A-Z0-9]*)$/.test(tokens[count]))
  )
    count++;
  if (count === 0) return null;
  return [tokens.slice(0, count).join(" "), tokens.slice(count).join(" ")];
}

export function parseAbbreviations(text: string): Abbreviation[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•●▪◦]\s+)?/u, "").trim())
    .filter(Boolean)
    .map((line) => {
      const match = /^(.+?)\s*(?:\t|:|\s[-–—=]\s)\s*(.+)$/.exec(line);
      if (match) return { short: match[1].trim(), full: match[2].trim() };
      const split = splitAtAbbreviationRun(line) ?? /^(\S+)\s+(.+)$/.exec(line)?.slice(1, 3);
      return split ? { short: split[0].trim(), full: split[1].trim() } : { short: line, full: "" };
    });
}

/** Whether the proposal has an Abstract page: always in some formats, in others once one is written. */
export function proposalHasAbstract(doc: ProjectDoc) {
  return universityOf(doc.details).layout.proposalAbstract === "always" || doc.abstract.trim() !== "";
}

/** Front pages the report prints, in its format's order: a list with nothing in it is left out. */
export function reportFrontPages(doc: ProjectDoc, has: { figures: boolean; tables: boolean }): FrontPage[] {
  return layoutOf(doc.details, doc.kind).frontPages.filter((page) => {
    if (page === "abbreviations") return parseAbbreviations(doc.abbreviations).length > 0;
    if (page === "figures") return has.figures;
    if (page === "tables") return has.tables;
    return true;
  });
}
