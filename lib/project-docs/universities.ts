import type { FrontPage } from "./report-pages";

/*
 * The formats the writer follows: a university's, for one of its
 * programmes. A document is written in one of them: its name heads the
 * cover, its emblem is the cover logo on offer, its registration number goes
 * under each student, new documents start from its wording and its outlines
 * (outlines.ts), and its layout sets the page: the binding margin, how the
 * report's captions look, which cover and letters it prints and which front
 * pages it has, in what order.
 * - Pokhara University's BCA: its project guidelines, with the spacing
 *   measured on an approved report.
 * - Tribhuvan University's BCA: "Project Work Details for BCA 4th sem"
 *   (Faculty of Humanities and Social Science, Project I, CACS256), its
 *   report format standards and specimen cover, recommendation and approval.
 * - Tribhuvan University's BSc CSIT: the Project Work course (CSC412) in the
 *   Institute of Science and Technology's B.Sc. CSIT syllabus, whose format
 *   standards are the BCA's; it gives no specimen pages, so the cover and
 *   letters are the BCA's in its own wording.
 */

/** A4's width, in inches. Every format prints on A4 with 1" top, bottom and right margins. */
export const pageWidthInches = 8.27;

export const universityKeys = ["pu", "tu-bca", "tu-csit"] as const;
export type UniversityKey = (typeof universityKeys)[number];

/** The wording a new document of each kind starts with (the student can change it). */
type KindWording = { documentLabel: string; fulfillment: string; degree: string };

/** How a format's pages are laid out, where formats differ. */
export type Layout = {
  /** The left (binding) margin, in inches. */
  leftMargin: number;
  /** The report's figure and table captions. */
  reportCaptions: "italic" | "bold";
  /** The report's front pages, in order (a list with nothing in it is left out when printed). */
  frontPages: readonly FrontPage[];
  /**
   * The cover and the report's letters: Pokhara's (the college heading the cover; a declaration, the supervisor's
   * acceptance and an approval on the college's letterhead) or Tribhuvan's specimens (the university heading the cover;
   * the supervisor's recommendation and an approval signed by four, each letter under the university's name).
   */
  pages: "pokhara" | "tribhuvan";
  /** Whether the proposal always has an Abstract page, or only once one is written (its guidelines don't ask for one). */
  proposalAbstract: "always" | "written";
  /** The report's chapter headings: "Chapter 1 Introduction" (the approved report) or "Chapter 1: Introduction" (Tribhuvan's chapter list). */
  chapterHeading: "space" | "colon";
};

export type University = {
  name: string;
  /** Before "Reg. No." on the cover and the declaration, e.g. "PU". */
  short: string;
  /** Shown on the start screen, e.g. "BCA". */
  programme: string;
  /** Under the head of department's signature on the letter of approval. */
  hodRole: string;
  /** Its emblem among the built-in cover logos (logos.ts). */
  logo: "pu" | "tu" | "ku";
  wording: { proposal: KindWording; report: KindWording };
  department: string;
  faculty: string;
  supervisorDepartment: string;
  layout: Layout;
};

export const universities: Record<UniversityKey, University> = {
  pu: {
    name: "Pokhara University",
    short: "PU",
    programme: "BCA",
    hodRole: "Head of Department",
    logo: "pu",
    wording: {
      proposal: {
        documentLabel: "A MINOR PROJECT PROPOSAL ON",
        fulfillment: "In Partial Fulfillment of the Requirement for the Bachelor's Degree of",
        degree: "Computer Application",
      },
      report: {
        documentLabel: "",
        fulfillment: "A Project Report Submitted in Partial Fulfillment of the Requirements for the Degree of",
        degree: "Bachelor of Computer Application (BCA)",
      },
    },
    department: "Department of Science and Technology",
    faculty: "Faculty of Science and Technology",
    supervisorDepartment: "Department of Computer Science",
    // As the approved report prints it: a 1.5" binding margin, italic captions, the lists before the contents.
    layout: {
      leftMargin: 1.5,
      reportCaptions: "italic",
      frontPages: [
        "declaration",
        "acceptance",
        "approval",
        "acknowledgement",
        "abstract",
        "abbreviations",
        "figures",
        "tables",
        "contents",
      ],
      pages: "pokhara",
      proposalAbstract: "always",
      chapterHeading: "space",
    },
  },
  "tu-bca": {
    name: "Tribhuvan University",
    short: "TU",
    programme: "BCA",
    hodRole: "Head of Department / Coordinator",
    logo: "tu",
    wording: {
      proposal: {
        documentLabel: "A PROJECT PROPOSAL",
        fulfillment: "In partial fulfillment of the requirements for the degree of",
        degree: "Bachelor of Computer Application (BCA)",
      },
      report: {
        documentLabel: "A PROJECT REPORT",
        fulfillment: "In partial fulfillment of the requirements for the degree of",
        degree: "Bachelor of Computer Application (BCA)",
      },
    },
    department: "Department of Computer Application",
    faculty: "Faculty of Humanities and Social Science",
    supervisorDepartment: "Department of Computer Application",
    // The guidelines' format standards: A4, 1" margins with 1.25" on the left, bold captions; the pages from the
    // certificate to the lists numbered i, ii, …, in the order the guidelines list them.
    layout: {
      leftMargin: 1.25,
      reportCaptions: "bold",
      frontPages: [
        "recommendation",
        "approval",
        "abstract",
        "acknowledgement",
        "contents",
        "abbreviations",
        "figures",
        "tables",
      ],
      pages: "tribhuvan",
      proposalAbstract: "written",
      chapterHeading: "colon",
    },
  },
  "tu-csit": {
    name: "Tribhuvan University",
    short: "TU",
    programme: "BSc CSIT",
    hodRole: "Head / Program Coordinator",
    logo: "tu",
    wording: {
      proposal: {
        documentLabel: "A PROJECT PROPOSAL",
        fulfillment: "In partial fulfillment of the requirements for the degree of",
        degree: "Bachelor of Science in Computer Science and Information Technology (B.Sc. CSIT)",
      },
      report: {
        documentLabel: "A PROJECT REPORT",
        fulfillment: "In partial fulfillment of the requirements for the degree of",
        degree: "Bachelor of Science in Computer Science and Information Technology (B.Sc. CSIT)",
      },
    },
    department: "Department of Computer Science and Information Technology",
    faculty: "Institute of Science and Technology",
    supervisorDepartment: "Department of Computer Science and Information Technology",
    // The same standards as the BCA's; the syllabus puts the acknowledgement before the abstract.
    layout: {
      leftMargin: 1.25,
      reportCaptions: "bold",
      frontPages: [
        "recommendation",
        "approval",
        "acknowledgement",
        "abstract",
        "contents",
        "abbreviations",
        "figures",
        "tables",
      ],
      pages: "tribhuvan",
      proposalAbstract: "written",
      chapterHeading: "colon",
    },
  },
};

/** The university a document's details are written for. */
export function universityOf(details: { university: UniversityKey }): University {
  return universities[details.university];
}

/** The width of the text between the side margins, in inches. */
export function textWidthInches(layout: Layout) {
  return pageWidthInches - layout.leftMargin - 1;
}
