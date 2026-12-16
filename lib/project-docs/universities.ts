/*
 * The universities whose format the writer follows. A document is written
 * for one of them: its name heads the cover, its emblem is the cover logo
 * on offer, its registration number goes under each student, and new
 * documents start from its wording. The page layout and the starting
 * outlines (outlines.ts) are Pokhara University's, the only format so far;
 * they move in here once a second university's format shows what differs.
 */

export const universityKeys = ["pu"] as const;
export type UniversityKey = (typeof universityKeys)[number];

/** The wording a new document of each kind starts with (the student can change it). */
type KindWording = { documentLabel: string; fulfillment: string; degree: string };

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
  },
};

/** The university a document's details are written for. */
export function universityOf(details: { university: UniversityKey }): University {
  return universities[details.university];
}
