import {
  type Details,
  type DocKind,
  newId,
  type ProjectDoc,
  referencesBlock,
  type Section,
  tableBlock,
  textBlock,
  figureBlock,
  type Block,
  newStudent,
} from "./model";
import { ganttFigure } from "./gantt";
import { figureOfUseCases } from "./use-case";
import { isUniversityLogo } from "./logos";
import { type UniversityKey, universities } from "./universities";

/*
 * Starting outlines, Pokhara University's (the only format so far, see
 * universities.ts). Students can rename, add and remove sections
 * afterwards, so these are only a head start.
 * Proposal:
 * - "guidelines": the 11 parts in Pokhara University's BCA project guidelines
 *   (Project II, Crimson College of Technology).
 * - "classic": the outline of an approved minor project proposal
 *   (Introduction, Objectives, Literature Review, Methodology, …).
 * Report:
 * - "guidelines": the seven chapters the same guidelines list for the report.
 * - "classic": the chapters of an approved minor project report.
 */

export type OutlineKey = "guidelines" | "classic";

export const outlineChoices: Record<DocKind, { value: OutlineKey; label: string; hint: string }[]> = {
  proposal: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The 11 parts the BCA project guidelines ask for: aim and scope, previous systems, requirements, design diagrams, budget and timeline.",
    },
    {
      value: "classic",
      label: "Approved minor project",
      hint: "Introduction, objectives, literature review, methodology with feasibility and design, conclusion and expected outcomes.",
    },
  ],
  report: [
    {
      value: "guidelines",
      label: "University guidelines",
      hint: "The seven chapters the BCA project guidelines ask for, from introduction and survey of technologies to testing and conclusions.",
    },
    {
      value: "classic",
      label: "Approved minor project",
      hint: "The chapters of an approved report: literature review, requirements, design, implementation and testing, results, conclusion.",
    },
  ],
};

type Draft = { title: string; hint?: string; unnumbered?: boolean; blocks?: Block[]; children?: Draft[] };

function build(drafts: Draft[]): Section[] {
  return drafts.map((draft) => ({
    id: newId(),
    title: draft.title,
    hint: draft.hint,
    ...(draft.unnumbered ? { unnumbered: true } : {}),
    blocks: draft.blocks ?? [textBlock()],
    children: build(draft.children ?? []),
  }));
}

function table(caption: string, header: string[], rows = 2) {
  const block = tableBlock(caption, header.length, rows + 1);
  block.rows[0] = [...header];
  return block;
}

function guidelines(): Draft[] {
  return [
    {
      title: "Introduction",
      hint: "Introduce the topic, the domain and what made you pick it, so a reader knows what follows.",
    },
    {
      title: "Aim and Scope",
      hint: "What the project sets out to do, what it includes and what it leaves out.",
    },
    {
      title: "Objectives",
      hint: "Specific, measurable goals, one bullet each.",
      blocks: [textBlock("- ")],
    },
    {
      title: "Study of Previous Systems",
      hint: "Existing solutions and similar projects, their strengths and weaknesses, and why yours is needed.",
    },
    {
      title: "Problem and Proposed Solution",
      hint: "The problem in the domain today and how your system solves it, including the gaps existing systems leave.",
    },
    {
      title: "Requirements",
      hint: "Short lead-in; the details go in the parts below.",
      children: [
        { title: "Functional Requirements", hint: "What the system does: user actions, processing, outputs." },
        { title: "Non-Functional Requirements", hint: "Performance, security, usability and scalability limits." },
        {
          title: "Requirement Prioritization",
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
      hint: "Hardware, software and licences, hosting and domain, human resources, other costs.",
      blocks: [textBlock(), table("Estimated Budget", ["Item", "Description", "Cost (NPR)"], 5)],
    },
    {
      title: "Timeline",
      hint: "Week-by-week plan as a Gantt chart: milestones, time for each phase and some buffer.",
      blocks: [textBlock(), ganttFigure()],
    },
    { title: "Conclusion", hint: "The project's value, expected outcomes and significance." },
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
        { title: "Context and Importance", hint: "Why the problem matters and who benefits." },
        { title: "Problem Statement", hint: "The issues in the current way of doing things." },
      ],
    },
    { title: "Objectives", hint: "The goals of the project, one per line.", blocks: [textBlock("- ")] },
    { title: "Literature Review", hint: "Related work and existing systems, with what they lack." },
    {
      title: "Methodology/Approach",
      hint: "The development model you follow (e.g. Agile) and why.",
      blocks: [textBlock(), figureBlock("Agile Model")],
      children: [
        {
          title: "Requirement Identification",
          hint: "How requirements will be gathered: interviews, observation, document review.",
          children: [
            {
              title: "Requirement Analysis",
              hint: "Functional and non-functional requirements, and the use case diagram.",
              blocks: [textBlock(), figureOfUseCases()],
            },
          ],
        },
        {
          title: "Feasibility Study",
          hint: "Technical, operational, economic and schedule feasibility, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        {
          title: "High Level Design",
          hint: "Frontend, backend, database and tools, and a flowchart.",
          blocks: [textBlock(), figureBlock("Flowchart")],
        },
      ],
    },
    { title: "Conclusion", hint: "What the project will achieve, in short." },
    { title: "Expected Outcomes", hint: "The deliverables: what will exist when the project is done." },
    { title: "References", hint: "One source per line, in IEEE style.", blocks: [referencesBlock()] },
  ];
}

/** A heading whose writing happens in its sub-sections: a short lead-in at most. */
const leadIn = (hint: string, children: Draft[], title: string): Draft => ({ title, hint, children });

const testCases = () =>
  table("Test Cases", ["Test Case", "Description", "Expected Result", "Actual Result", "Status"], 4);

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
          hint: "One row per meeting with your supervisor; they sign the last column by hand.",
          blocks: [
            textBlock("**Name of supervisor:** \n**Name of project:** "),
            table(
              "Supervisor Log File",
              [
                "Date (B.S.)",
                "Length of Session",
                "Method of Supervision",
                "Feedback from Supervisor",
                "Signature of Supervisor",
              ],
              6,
            ),
          ],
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
        { title: "Background of the Project", hint: "The domain, the problem today and why this project." },
        {
          title: "Project Objectives",
          hint: "What the project set out to do, one bullet each.",
          blocks: [textBlock("- ")],
        },
        leadIn(
          "",
          [
            { title: "Purpose", hint: "Why the system exists and who it is for." },
            { title: "Scope", hint: "What the system covers and what it leaves out." },
            { title: "Applicability", hint: "Where else the system or its ideas can be used." },
          ],
          "Purpose, Scope and Applicability",
        ),
        {
          title: "Achievements of the System",
          hint: "What the finished system does well, and what you learned building it.",
        },
        { title: "Organization of the Report", hint: "One line per chapter on what it covers." },
      ],
      "Introduction",
    ),
    {
      title: "Survey of Technologies",
      hint: "Similar and relevant projects or products, what they do and lack, and the technologies you chose and why.",
      blocks: [
        textBlock(),
        table("Comparison of Similar Systems", ["Feature", "System A", "System B", "This Project"], 4),
      ],
    },
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Problem Definition", hint: "The problem in detail, broken into the parts the system solves." },
        {
          title: "Requirements Specification",
          hint: "Functional requirements (what the system does) and non-functional ones (speed, security, usability).",
        },
        {
          title: "Planning and Scheduling",
          hint: "How the work was split over the weeks, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        {
          title: "Software and Hardware Requirements",
          hint: "What the system needs to run and to be built: devices, operating system, tools, libraries.",
        },
        {
          title: "Preliminary Product Description",
          hint: "The system's main functions and how users move through them.",
        },
        {
          title: "Conceptual Models",
          hint: "Use case diagram, data flow diagram or other models of the system.",
          blocks: [textBlock(), figureOfUseCases()],
        },
      ],
      "Requirements and Analysis",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Introduction", hint: "The design approach in short." },
        {
          title: "System Design",
          hint: "The architecture: the parts of the system and how they talk.",
          blocks: [textBlock(), figureBlock("System Architecture")],
        },
        {
          title: "Database Design",
          hint: "The tables and their relations, with the ER diagram.",
          blocks: [textBlock(), figureBlock("Entity Relationship Diagram")],
        },
        {
          title: "Interface Design",
          hint: "The main screens and how they were planned.",
          blocks: [textBlock(), figureBlock("User Interface Wireframe")],
        },
        { title: "Summary", hint: "The design in a few lines." },
      ],
      "Design",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Implementation Approaches", hint: "How the system was built: model, languages, frameworks, tools." },
        {
          title: "Coding Details and Code Efficiency",
          hint: "Key parts of the code and how they were kept fast and maintainable.",
        },
        leadIn(
          "How the system was tested.",
          [
            { title: "Unit Testing", hint: "Testing single functions and components." },
            { title: "Integration Testing", hint: "Testing the parts working together." },
            { title: "Beta Testing", hint: "Testing with real users and what they found." },
          ],
          "Testing Approach",
        ),
        { title: "Modifications and Improvements", hint: "What changed after testing." },
        {
          title: "Test Cases",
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
          hint: "The test results in summary.",
          blocks: [textBlock(), table("Test Summary Report", ["Test Type", "Total", "Passed", "Failed"], 3)],
        },
        { title: "User Documentation", hint: "How to use the system, screen by screen." },
      ],
      "Results and Discussion",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        leadIn(
          "What the project achieved.",
          [{ title: "Significance of the System", hint: "Why the system matters to its users." }],
          "Conclusion",
        ),
        { title: "Recommendation", hint: "What could be added or improved next." },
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
        { title: "Background", hint: "The domain, the problem today and why this project." },
        { title: "Objectives", hint: "What the project set out to do, one per line.", blocks: [textBlock("- ")] },
        leadIn(
          "",
          [
            { title: "Purpose", hint: "Why the system exists and who it is for." },
            { title: "Scope and Limitation", hint: "What the system covers, and what it doesn't." },
            { title: "Applicability", hint: "Where the system can be used." },
          ],
          "Purpose, Scope, and Applicability",
        ),
        { title: "Achievements", hint: "What the finished system does well." },
        { title: "Organization of Report", hint: "One line per chapter on what it covers." },
      ],
      "Introduction",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Review of the Similar/Relevant Projects",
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
        { title: "Requirements Specification", hint: "Functional and non-functional requirements." },
        {
          title: "Planning and Scheduling",
          hint: "The plan over the weeks, with the Gantt chart.",
          blocks: [textBlock(), ganttFigure()],
        },
        { title: "System Requirements", hint: "Hardware and software needed to build and run the system." },
        { title: "Preliminary Product Description", hint: "The main functions and how users move through them." },
      ],
      "Requirements and Analysis",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Introduction", hint: "The design approach in short." },
        {
          title: "System Design",
          hint: "The architecture of the system.",
          blocks: [textBlock(), figureBlock("System Architecture")],
        },
        {
          title: "Database Design",
          hint: "The tables and relations, with the ER diagram.",
          blocks: [textBlock(), figureBlock("Entity Relationship Diagram")],
        },
        {
          title: "Interface Design",
          hint: "The main screens.",
          blocks: [textBlock(), figureBlock("User Interface Wireframe")],
        },
      ],
      "Design",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Implementation Approaches", hint: "How the system was built." },
        {
          title: "Coding Details and Code Efficiency",
          hint: "Key parts of the code and how they were kept efficient.",
        },
        leadIn(
          "How the system was tested.",
          [
            { title: "Unit Testing", hint: "Testing single functions and components." },
            { title: "Integration Testing", hint: "Testing the parts working together." },
            { title: "User Testing", hint: "Testing with real users." },
          ],
          "Testing Approach",
        ),
        { title: "Modifications and Improvements", hint: "What changed after testing." },
        {
          title: "Test Cases",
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
          hint: "The test results in summary.",
          blocks: [textBlock(), table("Test Summary Report", ["Test Type", "Total", "Passed", "Failed"], 3)],
        },
        { title: "User Documentation", hint: "How to use the system, screen by screen." },
      ],
      "Results and Discussion",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        { title: "Conclusion", hint: "What the project achieved." },
        { title: "Recommendation", hint: "What could be added or improved next." },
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
    ...format.wording[kind],
    date: coverDate(),
    logoId: null,
    // The report's cover has the university's emblem; the proposal's, the college's own logo.
    logoSource: kind === "report" ? format.logo : "own",
    students: [newStudent()],
    faculty: format.faculty,
    supervisor: "",
    supervisorDepartment: format.supervisorDepartment,
    hod: "",
    letterheadId: null,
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
    ...universities[from.university].wording[kind],
    date: fresh.date,
    // A report keeps the university emblem picked for the proposal, else starts on its university's; a proposal goes
    // back to the college's logo.
    logoSource: kind === "report" ? (isUniversityLogo(from.logoSource) ? from.logoSource : fresh.logoSource) : "own",
    faculty: from.faculty || fresh.faculty,
    supervisorDepartment: from.supervisorDepartment || fresh.supervisorDepartment,
  };
}

export function outlineSections(kind: DocKind, key: OutlineKey): Section[] {
  if (kind === "report") return build(key === "guidelines" ? reportGuidelines() : reportClassic());
  return build(key === "guidelines" ? guidelines() : classic());
}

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
    sections: outlineSections(kind, key),
    updatedAt: new Date().toISOString(),
  };
}

export function newProposal(key: OutlineKey = "guidelines", details: Details = defaultDetails("proposal")): ProjectDoc {
  return newDoc("proposal", key, details);
}
