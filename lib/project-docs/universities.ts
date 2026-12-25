import type { DocKind } from "./model";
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
 * - Pokhara University's BCSIT: the BCA's format (the same university's
 *   guidelines) in its own degree's wording.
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

export const universityKeys = ["pu", "pu-bcsit", "tu-bca", "tu-csit"] as const;
export type UniversityKey = (typeof universityKeys)[number];

/** The wording a new document of each kind starts with (the student can change it). */
type KindWording = { documentLabel: string; fulfillment: string; degree: string };

/** How a format's pages are laid out, where formats differ. */
export type Layout = {
  /** The left (binding) margin, in inches. */
  leftMargin: number;
  /** The report's figure and table captions: italic, bold, or plain (neither). */
  reportCaptions: "italic" | "bold" | "plain";
  /** The report's front pages, in order (a list with nothing in it is left out when printed). */
  frontPages: readonly FrontPage[];
  /**
   * The cover and the report's letters: Pokhara's (the college heading the cover; a declaration, the supervisor's
   * acceptance and an approval on the college's letterhead) or Tribhuvan's specimens (the university heading the cover;
   * the supervisor's recommendation and an approval signed by four, each letter under the university's name).
   */
  pages: "pokhara" | "tribhuvan" | "internship";
  /** Whether the proposal always has an Abstract page, or only once one is written (its guidelines don't ask for one). */
  proposalAbstract: "always" | "written";
  /** The report's chapter headings: "Chapter 1 Introduction" (the approved report) or "Chapter 1: Introduction" (Tribhuvan's chapter list). */
  chapterHeading: "space" | "colon";
  /** How captions count: per chapter ("Figure 4.1", unset) or across the document ("Figure 4"). */
  captionNumbering?: "chapter" | "document";
  /** The lists of figures and of tables on one page, the tables' under the figures' (unset: a page each). */
  listsTogether?: boolean;
  /** Front pages titled otherwise than frontTitles (report-pages.ts) has them. */
  frontTitles?: Partial<Record<FrontPage, string>>;
  /** Headings and page titles in regular weight, not bold (as Pokhara's internship sample prints them). */
  plainHeadings?: boolean;
  /** The list of abbreviations as two columns, the short forms on the left (unset: a bulleted list). */
  abbreviationColumns?: boolean;
  /** The page numbers at the bottom right (unset: centred). */
  pageNumberSide?: "right";
};

export type University = {
  name: string;
  /** Before "Reg. No." on the cover and the declaration, e.g. "PU". */
  short: string;
  /** Shown on the start screen and the format button, e.g. "BCA". */
  programme: string;
  /** The programme's full name, as the format picker shows it. */
  programmeName: string;
  /** Under the head of department's signature on the letter of approval. */
  hodRole: string;
  /** Its emblem among the built-in cover logos (logos.ts). */
  logo: "pu" | "tu" | "ku";
  wording: { proposal: KindWording; report: KindWording };
  department: string;
  faculty: string;
  supervisorDepartment: string;
  layout: Layout;
  /** The internship report, for the programmes that have one: its wording and its own layout. */
  internship?: { wording: KindWording; layout: Layout };
};

/** Pokhara University's BCA, as its guidelines and an approved report lay it out. */
const pokharaBca: University = {
  name: "Pokhara University",
  short: "PU",
  programme: "BCA",
  programmeName: "Bachelor of Computer Application",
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
  // As Pokhara University's 2082 sample internship report prints it (InternshipFormat-2082, a sample, not a rulebook):
  // the 1.5" binding margin, chapters as "Chapter 1: Introduction" in regular weight, captions "Table 1: …" counted
  // across the report, the mentor's and the supervisor's recommendations unnumbered after the cover, and the lists of
  // figures and tables on one page.
  internship: {
    wording: {
      documentLabel: "AN INTERNSHIP REPORT",
      fulfillment: "In partial fulfillment of the requirement for the degree of",
      degree: "Bachelor of Computer Application (BCA)",
    },
    layout: {
      leftMargin: 1.5,
      reportCaptions: "plain",
      frontPages: [
        "mentorRecommendation",
        "supervisorRecommendation",
        "acknowledgement",
        "abstract",
        "contents",
        "figures",
        "tables",
        "abbreviations",
      ],
      pages: "internship",
      proposalAbstract: "always",
      chapterHeading: "colon",
      captionNumbering: "document",
      listsTogether: true,
      frontTitles: { figures: "List of Figures" },
      plainHeadings: true,
      abbreviationColumns: true,
      pageNumberSide: "right",
    },
  },
};

export const universities: Record<UniversityKey, University> = {
  pu: pokharaBca,
  // The BCA's pages, in the BCSIT's wording, until PU's own BCSIT project guidelines are in hand (none is published
  // online). The faculty is the one PU's 2023 BCSIT curriculum names; the departments are starting values the
  // student can change, not checked against a BCSIT report.
  "pu-bcsit": {
    ...pokharaBca,
    // Its internship report isn't in hand: no internship (not the BCA's).
    internship: undefined,
    programme: "BCSIT",
    programmeName: "Bachelor of Computer System and Information Technology",
    wording: {
      proposal: { ...pokharaBca.wording.proposal, degree: "Computer System and Information Technology" },
      report: {
        ...pokharaBca.wording.report,
        degree: "Bachelor of Computer System and Information Technology (BCSIT)",
      },
    },
    department: "Department of Computer System and Information Technology",
    faculty: "Faculty of Management Studies",
    supervisorDepartment: "Department of Computer System and Information Technology",
  },
  "tu-bca": {
    name: "Tribhuvan University",
    short: "TU",
    programme: "BCA",
    programmeName: "Bachelor of Computer Application",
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
    programmeName: "Bachelor of Science in Computer Science and Information Technology",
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

/** The format whose internship layout stands in when a format has none (only reached by a draft moved into one). */
const internshipFallback = "pu" as const;

/** The format's layout for a document of `kind`: the internship report's own, else the format's. */
export function layoutOf(source: { university: UniversityKey } | UniversityKey, kind: DocKind): Layout {
  const format = universities[typeof source === "string" ? source : source.university];
  if (kind !== "internship") return format.layout;
  return (format.internship ?? universities[internshipFallback].internship!).layout;
}

/** The wording a new document of `kind` starts with in the format. */
export function wordingOf(key: UniversityKey, kind: DocKind): KindWording {
  const format = universities[key];
  if (kind !== "internship") return format.wording[kind];
  return (format.internship ?? universities[internshipFallback].internship!).wording;
}

/** Whether the format has documents of `kind` (every format has the proposal and the report). */
export function offersKind(key: UniversityKey, kind: DocKind) {
  return kind !== "internship" || Boolean(universities[key].internship);
}

/** The width of the text between the side margins, in inches. */
export function textWidthInches(layout: Layout) {
  return pageWidthInches - layout.leftMargin - 1;
}

/** A format's short name, e.g. "TU · BSc CSIT". */
export function formatLabel(key: UniversityKey) {
  return `${universities[key].short} · ${universities[key].programme}`;
}

/** The universities the writer has formats for, each with its programmes' formats, in the order they're offered. */
export const formatGroups: { name: string; short: string; formats: UniversityKey[] }[] = universityKeys.reduce(
  (groups, key) => {
    const { name, short } = universities[key];
    const group = groups.find((item) => item.name === name);
    if (group) group.formats.push(key);
    else groups.push({ name, short, formats: [key] });
    return groups;
  },
  [] as { name: string; short: string; formats: UniversityKey[] }[],
);

/** The universities and their formats that have documents of `kind` (the internship report: only some formats). */
export function formatGroupsFor(kind: DocKind) {
  return formatGroups
    .map((group) => ({ ...group, formats: group.formats.filter((key) => offersKind(key, kind)) }))
    .filter((group) => group.formats.length > 0);
}

/** `key` when it has documents of `kind`, else the first format that does. */
export function formatFor(key: UniversityKey, kind: DocKind): UniversityKey {
  return offersKind(key, kind) ? key : formatGroupsFor(kind)[0].formats[0];
}

/** A format key from a link (`?format=`), or null when it names none. */
export function parseFormat(value: string | null | undefined): UniversityKey | null {
  return (universityKeys as readonly string[]).includes(value ?? "") ? (value as UniversityKey) : null;
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The format for a programme in the catalog, by the university's and the programme's short names (or slugs), so its
 * pages can offer the writer: e.g. TU and "BSc CSIT" (or "bsc-csit") is "tu-csit". BCIS is what Pokhara's BCSIT was
 * called before.
 */
export function formatForProgramme(university: string, programme: string): UniversityKey | null {
  const place = squash(university);
  const course = squash(programme);
  const tribhuvan = place === "tu" || place.startsWith("tribhuvan");
  const pokhara = place === "pu" || place.startsWith("pokhara");
  if (pokhara && course === "bca") return "pu";
  if (pokhara && (course === "bcsit" || course === "bcis")) return "pu-bcsit";
  if (tribhuvan && course === "bca") return "tu-bca";
  if (tribhuvan && (course === "bsccsit" || course === "csit")) return "tu-csit";
  return null;
}

/**
 * The writer's address, opening on a format and a kind (the site's pages link to it so).
 *
 * Workaround for a race in Next 16.5's client router: a <Link> to the writer with a query (a format, a kind, a draft)
 * takes prefetch={false}. The writer is a static page, prerendered without a query. When the click lands after Next
 * has prefetched the link's route but before its segments arrive (a click right after the page loads, or on a slow
 * connection), Next asks the server for the page, gets the prerendered one, can't match it to the query, refreshes,
 * and when its segment prefetch lands in between it gives up and reloads /tools/project-docs without the query: the
 * writer opens on the default kind, not the one linked. Unprefetched, the click takes Next's plain navigation, which
 * doesn't hit this. Links without a query (`writerHref()`) are unaffected and keep their prefetch. Follow-up: drop the
 * prefetch={false}s once a Next upgrade passes `e2e/public.e2e.ts` "open the proposal and report writer" with
 * --repeat-each 48 with them removed.
 */
export function writerHref(format?: UniversityKey, kind?: DocKind) {
  const query = new URLSearchParams();
  if (format) query.set("format", format);
  if (kind) query.set("kind", kind);
  const search = query.toString();
  return `/tools/project-docs${search ? `?${search}` : ""}`;
}
