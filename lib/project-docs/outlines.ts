import {
  type Details,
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

/*
 * Starting outlines for a proposal. Students can rename, add and remove
 * sections afterwards, so these are only a head start:
 * - "guidelines": the 11 parts in Pokhara University's BCA project guidelines
 *   (Project II, Crimson College of Technology).
 * - "classic": the outline of an approved minor project proposal
 *   (Introduction, Objectives, Literature Review, Methodology, …).
 */

export type OutlineKey = "guidelines" | "classic";

export const outlineChoices: { value: OutlineKey; label: string; hint: string }[] = [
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
];

type Draft = { title: string; hint?: string; blocks?: Block[]; children?: Draft[] };

function build(drafts: Draft[]): Section[] {
  return drafts.map((draft) => ({
    id: newId(),
    title: draft.title,
    hint: draft.hint,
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
      hint: "Specific, measurable goals, one per line starting with \"- \".",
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
      hint: "One diagram per part; draw them in draw.io or similar and add the image.",
      blocks: [],
      children: [
        { title: "ER Diagram", blocks: [figureBlock("Entity Relationship Diagram")] },
        { title: "Use Case Diagram", blocks: [figureBlock("Use Case Diagram")] },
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
      blocks: [textBlock(), figureBlock("Gantt Chart")],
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
              blocks: [textBlock(), figureBlock("Use Case Diagram")],
            },
          ],
        },
        {
          title: "Feasibility Study",
          hint: "Technical, operational, economic and schedule feasibility, with the Gantt chart.",
          blocks: [textBlock(), figureBlock("Gantt Chart")],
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

const monthYear = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });

/** "July, 2026", the way the cover prints the date. */
export function coverDate(date = new Date()) {
  const [month, year] = monthYear.format(date).split(" ");
  return `${month}, ${year}`;
}

export function defaultDetails(): Details {
  return {
    title: "",
    college: "",
    collegeAddress: "",
    university: "Pokhara University",
    department: "Department of Science and Technology",
    documentLabel: "A MINOR PROJECT PROPOSAL ON",
    submittedTo: "",
    fulfillment: "In Partial Fulfillment of the Requirement for the Bachelor's Degree of",
    degree: "Computer Application",
    date: coverDate(),
    logoId: null,
    students: [newStudent()],
  };
}

export function outlineSections(key: OutlineKey): Section[] {
  return build(key === "guidelines" ? guidelines() : classic());
}

export function newProposal(key: OutlineKey = "guidelines", details: Details = defaultDetails()): ProjectDoc {
  return {
    version: 1,
    kind: "proposal",
    details,
    abstract: "",
    sections: outlineSections(key),
    updatedAt: new Date().toISOString(),
  };
}
