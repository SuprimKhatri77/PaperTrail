import {
  type Details,
  type DocKind,
  type ProjectDoc,
  referencesBlock,
  supervisorLogBlock,
  type Section,
  textBlock,
  figureBlock,
  newStudent,
} from "./model";
import { ganttFigure } from "./gantt";
import { figureOfUseCases } from "./use-case";
import { isUniversityLogo } from "./logos";
import { build, type Draft, leadIn, table, testCases, type Words } from "./outline-draft";
import { internshipGuidelines } from "./outlines-internship";
import {
  tuBcaProposal,
  tuBcaReport,
  tuCsitProposal,
  tuCsitReportObjectOriented,
  tuCsitReportStructured,
} from "./outlines-tu";
import { type UniversityKey, universities, universityKeys, wordingOf } from "./universities";

/*
 * Starting outlines, each format's own (universities.ts). Students can
 * rename, add and remove sections afterwards, so these are only a head
 * start. Tribhuvan University's are in outlines-tu.ts; Pokhara
 * University's are here.
 * Proposal:
 * - "guidelines": the 11 parts in Pokhara University's BCA project guidelines
 *   (Project II, Crimson College of Technology).
 * - "classic": the outline of an approved minor project proposal
 *   (Introduction, Objectives, Literature Review, Methodology, …).
 * Report:
 * - "guidelines": the seven chapters the same guidelines list for the report.
 * - "classic": the chapters of an approved minor project report.
 */

export type OutlineKey = "guidelines" | "classic" | "structured" | "object-oriented";

type OutlineChoice = { value: OutlineKey; label: string; hint: string; drafts: () => Draft[] };

const pokharaChoices: Record<DocKind, OutlineChoice[]> = {
  proposal: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The 11 parts the BCA project guidelines ask for: aim and scope, previous systems, requirements, design diagrams, budget and timeline.",
      drafts: guidelines,
    },
    {
      value: "classic",
      label: "Approved minor project",
      hint: "Introduction, objectives, literature review, methodology with feasibility and design, conclusion and expected outcomes.",
      drafts: classic,
    },
  ],
  report: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The seven chapters the BCA project guidelines ask for, from introduction and survey of technologies to testing and conclusions.",
      drafts: reportGuidelines,
    },
    {
      value: "classic",
      label: "Approved minor project",
      hint: "The chapters of an approved report: literature review, requirements, design, implementation and testing, results, conclusion.",
      drafts: reportClassic,
    },
  ],
  internship: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The four chapters of Pokhara University's sample internship report: the organization, your activities with a weekly log, the project and what you learned.",
      drafts: internshipGuidelines,
    },
  ],
};

const tribhuvanBcaChoices: Record<DocKind, OutlineChoice[]> = {
  proposal: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The seven parts TU's BCA project guidelines prescribe: problem, objectives, methodology with feasibility and design, Gantt chart, expected outcome.",
      drafts: tuBcaProposal,
    },
  ],
  report: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The five chapters TU's BCA project guidelines prescribe, from introduction and literature review to analysis and design, testing and conclusion.",
      drafts: tuBcaReport,
    },
  ],
  // No internship report in Tribhuvan University's formats yet (offersKind).
  internship: [],
};

const tribhuvanCsitChoices: Record<DocKind, OutlineChoice[]> = {
  proposal: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The six parts the CSIT Project Work syllabus prescribes: problem, objectives, methodology with feasibility, schedule and design, expected outcome.",
      drafts: tuCsitProposal,
    },
  ],
  report: [
    {
      value: "structured",
      label: "Structured analysis and design",
      hint: "The six chapters the CSIT syllabus prescribes, analysed with an ER diagram and DFDs, designed as normalized relations, forms and interfaces.",
      drafts: tuCsitReportStructured,
    },
    {
      value: "object-oriented",
      label: "Object-oriented analysis and design",
      hint: "The same six chapters, analysed with class, state, sequence and activity diagrams, designed with component and deployment diagrams.",
      drafts: tuCsitReportObjectOriented,
    },
  ],
  // No internship report in Tribhuvan University's formats yet (offersKind).
  internship: [],
};

const choices: Record<UniversityKey, Record<DocKind, OutlineChoice[]>> = {
  pu: pokharaChoices,
  "pu-bcsit": pokharaChoices,
  "tu-bca": tribhuvanBcaChoices,
  "tu-csit": tribhuvanCsitChoices,
};

/** The outlines a new document of `kind` in `university`'s format can start from, the first its default. */
export function outlineChoices(university: UniversityKey, kind: DocKind): OutlineChoice[] {
  const offered = choices[university][kind];
  // A format without the kind (only reached by a draft moved into it) lays it out as Pokhara's, so starts from its.
  return offered.length > 0 ? offered : pokharaChoices[kind];
}

/** Where a section's word target is kept: its titles from the top, and whether it has sections under it. */
export const wordsKey = (titles: string[], parent: boolean) =>
  titles.map((title) => title.replace(/\*+/g, "").replace(/\s+/g, " ").trim().toLowerCase()).join(" › ") +
  (parent ? " ›" : "");

const targets = new Map<string, Map<string, Words>>();

/**
 * The word targets of the starting outlines of `kind` (outline-draft.ts), by wordsKey: `university`'s first, then
 * the other formats' (a draft moved to another format keeps its sections).
 */
export function wordTargets(university: UniversityKey, kind: DocKind): Map<string, Words> {
  const cached = targets.get(`${university} ${kind}`);
  if (cached) return cached;
  const found = new Map<string, Words>();
  const walk = (drafts: Draft[], above: string[]) => {
    for (const draft of drafts) {
      const titles = [...above, draft.title];
      const key = wordsKey(titles, (draft.children ?? []).length > 0);
      if (draft.words && !found.has(key)) found.set(key, draft.words);
      walk(draft.children ?? [], titles);
    }
  };
  for (const each of [university, ...universityKeys.filter((key) => key !== university)])
    for (const choice of outlineChoices(each, kind)) walk(choice.drafts(), []);
  targets.set(`${university} ${kind}`, found);
  return found;
}

function guidelines(): Draft[] {
  return [
    {
      title: "Introduction",
      words: [250, 400],
      hint: "Introduce the topic, the domain and what made you pick it, so a reader knows what follows.",
    },
    {
      title: "Aim and Scope",
      words: [200, 300],
      hint: "What the project sets out to do, what it includes and what it leaves out.",
    },
    {
      title: "Objectives",
      words: [80, 150],
      hint: "Specific, measurable goals, one bullet each.",
      blocks: [textBlock("- ")],
    },
    {
      title: "Study of Previous Systems",
      words: [400, 600],
      hint: "Existing solutions and similar projects, their strengths and weaknesses, and why yours is needed.",
    },
    {
      title: "Problem and Proposed Solution",
      words: [300, 450],
      hint: "The problem in the domain today and how your system solves it, including the gaps existing systems leave.",
    },
    {
      title: "Requirements",
      hint: "Short lead-in; the details go in the parts below.",
      children: [
        {
          title: "Functional Requirements",
          words: [250, 400],
          hint: "What the system does: user actions, processing, outputs.",
        },
        {
          title: "Non-Functional Requirements",
          words: [150, 250],
          hint: "Performance, security, usability and scalability limits.",
        },
        {
          title: "Requirement Prioritization",
          words: [50, 100],
          hint: "MoSCoW: Must have, Should have, Could have, Won't have.",
          blocks: [table("Requirement Prioritization", ["Priority", "Requirement", "Category", "Status"], 3)],
        },
      ],
    },
    {
      title: "System Design",
      hint: "One diagram per part. The use case diagram is drawn from your lists; the data flow, ER and class diagrams start on the canvas from it. Draw the others in draw.io or similar and add the image.",
      blocks: [],
      children: [
        { title: "ER Diagram", blocks: [figureBlock("Entity Relationship Diagram")] },
        { title: "Use Case Diagram", blocks: [figureOfUseCases()] },
        { title: "Data Flow Diagram", blocks: [figureBlock("Data Flow Diagram")] },
        { title: "UML Class Diagram", blocks: [figureBlock("Class Diagram")] },
      ],
    },
    {
      title: "Budget",
      words: [80, 150],
      hint: "Hardware, software and licences, hosting and domain, human resources, other costs.",
      blocks: [textBlock(), table("Estimated Budget", ["Item", "Description", "Cost (NPR)"], 5)],
    },
    {
      title: "Timeline",
      words: [80, 150],
      hint: "Week-by-week plan as a Gantt chart: milestones, time for each phase and some buffer.",
      blocks: [textBlock(), ganttFigure()],
    },
    { title: "Conclusion", words: [150, 250], hint: "The project's value, expected outcomes and significance." },
    {
      title: "References",
      hint: "One source per line, in IEEE style; they are numbered [1], [2], … for you.",
      blocks: [referencesBlock()],
    },
  ];
}

function classic(): Draft[] {
  return [
    {
      title: "Introduction",
      hint: "What the system is and where it will be used.",
      children: [
        { title: "Context and Importance", words: [200, 300], hint: "Why the problem matters and who benefits." },
        { title: "Problem Statement", words: [200, 300], hint: "The issues in the current way of doing things." },
      ],
    },
    {
      title: "Objectives",
      words: [80, 150],
      hint: "The goals of the project, one per line.",
      blocks: [textBlock("- ")],
    },
    { title: "Literature Review", words: [400, 600], hint: "Related work and existing systems, with what they lack." },
    {
      title: "Methodology/Approach",
      words: [100, 180],
      hint: "The development model you follow (e.g. Agile) and why.",
      blocks: [textBlock(), figureBlock("Agile Model")],
      children: [
        {
          title: "Requirement Identification",
          hint: "How requirements will be gathered: interviews, observation, document review.",
          children: [
            {
              title: "Requirement Analysis",
              words: [300, 450],
              hint: "Functional and non-functional requirements, and the use case diagram.",
              blocks: [textBlock(), figureOfUseCases()],
            },
          ],
        },
        {
          title: "Feasibility Study",
          words: [250, 400],
          hint: "Technical, operational, economic and schedule feasibility, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        {
          title: "High Level Design",
          words: [250, 400],
          hint: "Frontend, backend, database and tools, and a flowchart.",
          blocks: [textBlock(), figureBlock("Flowchart")],
        },
      ],
    },
    { title: "Conclusion", words: [150, 250], hint: "What the project will achieve, in short." },
    {
      title: "Expected Outcomes",
      words: [120, 200],
      hint: "The deliverables: what will exist when the project is done.",
    },
    { title: "References", hint: "One source per line, in IEEE style.", blocks: [referencesBlock()] },
  ];
}

/** The parts every report ends with: REFERENCES and the APPENDIX with the supervisor's log. */
function reportEnd(): Draft[] {
  return [
    {
      title: "REFERENCES",
      unnumbered: true,
      hint: "One source per line, in IEEE style; they are numbered [1], [2], … for you.",
      blocks: [referencesBlock()],
    },
    {
      title: "APPENDIX",
      unnumbered: true,
      hint: "Screenshots of the finished system, one figure each, then the supervisor's log.",
      blocks: [figureBlock("Landing Page")],
      children: [
        {
          title: "Supervisor Log File",
          hint: "On a page of its own: one row per meeting with your supervisor, who signs the last column by hand.",
          blocks: [supervisorLogBlock()],
        },
      ],
    },
  ];
}

function reportGuidelines(): Draft[] {
  return [
    leadIn(
      "A short lead-in to the chapter; the writing goes in the parts below.",
      [
        {
          title: "Background of the Project",
          words: [400, 600],
          hint: "The domain, the problem today and why this project.",
        },
        {
          title: "Project Objectives",
          words: [100, 180],
          hint: "What the project set out to do, one bullet each.",
          blocks: [textBlock("- ")],
        },
        leadIn(
          "",
          [
            { title: "Purpose", words: [150, 250], hint: "Why the system exists and who it is for." },
            { title: "Scope", words: [150, 250], hint: "What the system covers and what it leaves out." },
            { title: "Applicability", words: [120, 200], hint: "Where else the system or its ideas can be used." },
          ],
          "Purpose, Scope and Applicability",
        ),
        {
          title: "Achievements of the System",
          words: [200, 300],
          hint: "What the finished system does well, and what you learned building it.",
        },
        { title: "Organization of the Report", words: [120, 200], hint: "One line per chapter on what it covers." },
      ],
      "Introduction",
    ),
    {
      title: "Survey of Technologies",
      words: [800, 1200],
      hint: "Similar and relevant projects or products, what they do and lack, and the technologies you chose and why.",
      blocks: [
        textBlock(),
        table("Comparison of Similar Systems", ["Feature", "System A", "System B", "This Project"], 4),
      ],
    },
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Problem Definition",
          words: [300, 450],
          hint: "The problem in detail, broken into the parts the system solves.",
        },
        {
          title: "Requirements Specification",
          words: [400, 600],
          hint: "Functional requirements (what the system does) and non-functional ones (speed, security, usability).",
        },
        {
          title: "Planning and Scheduling",
          words: [150, 250],
          hint: "How the work was split over the weeks, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        {
          title: "Software and Hardware Requirements",
          words: [150, 250],
          hint: "What the system needs to run and to be built: devices, operating system, tools, libraries.",
        },
        {
          title: "Preliminary Product Description",
          words: [300, 500],
          hint: "The system's main functions and how users move through them.",
        },
        {
          title: "Conceptual Models",
          words: [200, 350],
          hint: "Use case diagram, data flow diagram or other models of the system.",
          blocks: [textBlock(), figureOfUseCases()],
        },
      ],
      "Requirements and Analysis",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Introduction", words: [120, 200], hint: "The design approach in short." },
        {
          title: "System Design",
          words: [300, 500],
          hint: "The architecture: the parts of the system and how they talk. Its figure starts from a drawing to rename.",
          blocks: [textBlock(), figureBlock("System Architecture")],
        },
        {
          title: "Database Design",
          words: [300, 500],
          hint: "The tables and their relations, with the ER diagram.",
          blocks: [textBlock(), figureBlock("Entity Relationship Diagram")],
        },
        {
          title: "Interface Design",
          words: [300, 500],
          hint: "The main screens and how they were planned.",
          blocks: [textBlock(), figureBlock("User Interface Wireframe")],
        },
        { title: "Summary", words: [100, 180], hint: "The design in a few lines." },
      ],
      "Design",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Implementation Approaches",
          words: [300, 450],
          hint: "How the system was built: model, languages, frameworks, tools.",
        },
        {
          title: "Coding Details and Code Efficiency",
          words: [400, 600],
          hint: "Key parts of the code and how they were kept fast and maintainable.",
        },
        leadIn(
          "How the system was tested.",
          [
            { title: "Unit Testing", words: [150, 250], hint: "Testing single functions and components." },
            { title: "Integration Testing", words: [150, 250], hint: "Testing the parts working together." },
            { title: "Beta Testing", words: [150, 250], hint: "Testing with real users and what they found." },
          ],
          "Testing Approach",
        ),
        { title: "Modifications and Improvements", words: [200, 300], hint: "What changed after testing." },
        {
          title: "Test Cases",
          words: [80, 150],
          hint: "Each test with its expected and actual result.",
          blocks: [textBlock(), testCases()],
        },
      ],
      "Implementation and Testing",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Test Reports",
          words: [150, 250],
          hint: "The test results in summary.",
          blocks: [textBlock(), table("Test Summary Report", ["Test Type", "Total", "Passed", "Failed"], 3)],
        },
        { title: "User Documentation", words: [300, 500], hint: "How to use the system, screen by screen." },
      ],
      "Results and Discussion",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          ...leadIn(
            "What the project achieved.",
            [{ title: "Significance of the System", words: [150, 250], hint: "Why the system matters to its users." }],
            "Conclusion",
          ),
          words: [120, 200],
        },
        { title: "Recommendation", words: [150, 250], hint: "What could be added or improved next." },
      ],
      "Conclusions",
    ),
    ...reportEnd(),
  ];
}

function reportClassic(): Draft[] {
  return [
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Background", words: [400, 600], hint: "The domain, the problem today and why this project." },
        {
          title: "Objectives",
          words: [100, 180],
          hint: "What the project set out to do, one per line.",
          blocks: [textBlock("- ")],
        },
        leadIn(
          "",
          [
            { title: "Purpose", words: [150, 250], hint: "Why the system exists and who it is for." },
            { title: "Scope and Limitation", words: [150, 250], hint: "What the system covers, and what it doesn't." },
            { title: "Applicability", words: [120, 200], hint: "Where the system can be used." },
          ],
          "Purpose, Scope, and Applicability",
        ),
        { title: "Achievements", words: [200, 300], hint: "What the finished system does well." },
        { title: "Organization of Report", words: [120, 200], hint: "One line per chapter on what it covers." },
      ],
      "Introduction",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Review of the Similar/Relevant Projects",
          words: [800, 1200],
          hint: "Existing systems, what they do and lack, and how yours differs.",
          blocks: [
            textBlock(),
            table("Comparison of Similar Systems", ["Feature", "System A", "System B", "This Project"], 4),
          ],
        },
      ],
      "Literature Review",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Requirements Specification", words: [400, 600], hint: "Functional and non-functional requirements." },
        {
          title: "Planning and Scheduling",
          words: [150, 250],
          hint: "The plan over the weeks, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        {
          title: "System Requirements",
          words: [150, 250],
          hint: "Hardware and software needed to build and run the system.",
        },
        {
          title: "Preliminary Product Description",
          words: [300, 500],
          hint: "The main functions and how users move through them.",
        },
      ],
      "Requirements and Analysis",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Introduction", words: [120, 200], hint: "The design approach in short." },
        {
          title: "System Design",
          words: [300, 500],
          hint: "The architecture of the system. Its figure starts from a drawing to rename.",
          blocks: [textBlock(), figureBlock("System Architecture")],
        },
        {
          title: "Database Design",
          words: [300, 500],
          hint: "The tables and relations, with the ER diagram.",
          blocks: [textBlock(), figureBlock("Entity Relationship Diagram")],
        },
        {
          title: "Interface Design",
          words: [300, 500],
          hint: "The main screens.",
          blocks: [textBlock(), figureBlock("User Interface Wireframe")],
        },
      ],
      "Design",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Implementation Approaches", words: [300, 450], hint: "How the system was built." },
        {
          title: "Coding Details and Code Efficiency",
          words: [400, 600],
          hint: "Key parts of the code and how they were kept efficient.",
        },
        leadIn(
          "How the system was tested.",
          [
            { title: "Unit Testing", words: [150, 250], hint: "Testing single functions and components." },
            { title: "Integration Testing", words: [150, 250], hint: "Testing the parts working together." },
            { title: "User Testing", words: [150, 250], hint: "Testing with real users." },
          ],
          "Testing Approach",
        ),
        { title: "Modifications and Improvements", words: [200, 300], hint: "What changed after testing." },
        {
          title: "Test Cases",
          words: [80, 150],
          hint: "Each test with its expected and actual result.",
          blocks: [textBlock(), testCases()],
        },
      ],
      "Implementation and Testing",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Test Reports",
          words: [150, 250],
          hint: "The test results in summary.",
          blocks: [textBlock(), table("Test Summary Report", ["Test Type", "Total", "Passed", "Failed"], 3)],
        },
        { title: "User Documentation", words: [300, 500], hint: "How to use the system, screen by screen." },
      ],
      "Results and Discussion",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Conclusion", words: [200, 300], hint: "What the project achieved." },
        { title: "Recommendation", words: [150, 250], hint: "What could be added or improved next." },
      ],
      "Conclusion",
    ),
    ...reportEnd(),
  ];
}

const monthYear = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });

/** "July, 2026", the way the cover prints the date. */
export function coverDate(date = new Date()) {
  const [month, year] = monthYear.format(date).split(" ");
  return `${month}, ${year}`;
}

/**
 * Whether a new cover starts on the university's emblem: the report's always; the proposal's in Tribhuvan
 * University's formats (as its specimen cover), while Pokhara's approved proposals carry the college's own logo.
 */
function emblemOnCover(kind: DocKind, university: UniversityKey) {
  // The internship report's cover carries the college's logo, as the sample's does.
  if (kind === "internship") return false;
  return kind === "report" || universities[university].layout.pages === "tribhuvan";
}

/** A new document's cover details, in `university`'s wording. */
export function defaultDetails(kind: DocKind = "proposal", university: UniversityKey = "pu"): Details {
  const format = universities[university];
  return {
    title: "",
    college: "",
    collegeAddress: "",
    university,
    department: format.department,
    submittedTo: "",
    ...wordingOf(university, kind),
    date: coverDate(),
    logoId: null,
    logoSource: emblemOnCover(kind, university) ? format.logo : "own",
    students: [newStudent()],
    faculty: format.faculty,
    supervisor: "",
    supervisorDesignation: "",
    supervisorDepartment: format.supervisorDepartment,
    hod: "",
    hodDesignation: "",
    letterheadId: null,
    role: "",
    organization: "",
    mentor: "",
    mentorDesignation: "",
    place: "",
  };
}

/**
 * Cover details for a new document of `kind` from another one's: the
 * university, college, students, supervisor and title carry over (the
 * report follows the proposal of the same project); the lines each document
 * words its own way start from that kind's wording, and a fresh date.
 */
export function carryDetails(from: Details, kind: DocKind): Details {
  const fresh = defaultDetails(kind, from.university);
  return {
    ...from,
    ...wordingOf(from.university, kind),
    date: fresh.date,
    // A cover that starts on the emblem keeps the emblem picked before, else starts on its university's; one that
    // doesn't (a Pokhara proposal) goes back to the college's logo.
    logoSource: emblemOnCover(kind, from.university)
      ? isUniversityLogo(from.logoSource)
        ? from.logoSource
        : fresh.logoSource
      : "own",
    faculty: from.faculty || fresh.faculty,
    supervisorDepartment: from.supervisorDepartment || fresh.supervisorDepartment,
    // The internship report is one student's: the first of a team's (the form has room for one).
    students: kind === "internship" ? from.students.slice(0, 1) : from.students,
  };
}

/** The cover lines each format words its own way. */
const formatWorded = [
  "documentLabel",
  "fulfillment",
  "degree",
  "department",
  "faculty",
  "supervisorDepartment",
] as const;

/**
 * Cover details moved to the format `to`. The lines each format words its own way (the degree, the faculty, the
 * departments) change only where they still read as the old format started them, so whatever the student typed
 * stays; so does the logo, unless it's still the one the old format started with. Everything else (the title, the
 * college, the students, the supervisor) carries over.
 */
export function switchFormat(details: Details, kind: DocKind, to: UniversityKey): Details {
  const before = defaultDetails(kind, details.university);
  const after = defaultDetails(kind, to);
  const next: Details = { ...details, university: to };
  for (const key of formatWorded) if (details[key].trim() === before[key].trim()) next[key] = after[key];
  const ownLogo = details.logoSource === "own" && details.logoId;
  if (details.logoSource === before.logoSource && !ownLogo) next.logoSource = after.logoSource;
  return next;
}

/** The sections of outline `key` (the format's first when it has no such outline). */
export function outlineSections(kind: DocKind, key: OutlineKey, university: UniversityKey = "pu"): Section[] {
  const offered = outlineChoices(university, kind);
  return build((offered.find((choice) => choice.value === key) ?? offered[0]).drafts());
}

/** A new document of `kind` in its details' format, from outline `key`. */
export function newDoc(
  kind: DocKind,
  key: OutlineKey = "guidelines",
  details: Details = defaultDetails(kind),
): ProjectDoc {
  return {
    version: 1,
    kind,
    details,
    abstract: "",
    acknowledgement: "",
    abbreviations: "",
    sections: outlineSections(kind, key, details.university),
    updatedAt: new Date().toISOString(),
  };
}

export function newProposal(key: OutlineKey = "guidelines", details: Details = defaultDetails("proposal")): ProjectDoc {
  return newDoc("proposal", key, details);
}
