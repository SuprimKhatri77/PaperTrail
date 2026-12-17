import type { FrontPage } from "./report-pages";

/*
 * The universities whose format the writer follows. A document is written
 * for one of them: its name heads the cover, its emblem is the cover logo
 * on offer, its registration number goes under each student, new documents
 * start from its wording, and its layout sets the page: the binding margin,
 * how the report's captions look and which front pages it has, in what
 * order. The starting outlines (outlines.ts) are still Pokhara University's.
 */

/** A4's width, in inches. Every format prints on A4 with 1" top, bottom and right margins. */
export const pageWidthInches = 8.27;

export const universityKeys = ["pu"] as const;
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
};

export type University = {
  name: string;
  /** Before "Reg. No." on the cover and the declaration, e.g. "PU". */
  short: string;
  /** Shown on the start screen, e.g. "BCA". */
  programme: string;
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
