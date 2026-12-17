import { ganttFigure } from "./gantt";
import { figureBlock, referencesBlock, supervisorLogBlock, textBlock } from "./model";
import { type Draft, leadIn, table, testCases } from "./outline-draft";
import { figureOfUseCases } from "./use-case";

/*
 * Tribhuvan University's starting outlines, as its guidelines prescribe them.
 * BCA ("Project Work Details for BCA 4th sem", Project I, CACS256): the
 * proposal's seven parts and the report's five chapters, then the
 * appendices, references and bibliography in that order. BSc CSIT (the
 * Project Work course, CSC412, in the B.Sc. CSIT syllabus): the proposal's
 * six parts and the report's six chapters, its analysis and design either
 * structured (ER diagram, DFD) or object-oriented (class, state, sequence,
 * activity, component and deployment diagrams), then the references,
 * bibliography and appendices in that order. Headings are TU's,
 * numbered by the writer (numbering.ts). Where TU goes a level deeper than
 * the writer's three (the functional and non-functional requirements, the
 * kinds of feasibility in the report), those are bold lead-ins in the text.
 * TU asks students to avoid basic definitions and relate each concept to
 * their own project; the hints say so where it matters.
 */

const objectives = (): Draft => ({
  title: "Objectives",
  hint: "Specific, measurable goals, one bullet each.",
  blocks: [textBlock("- ")],
});

const costTable = () => table("Estimated Cost", ["Item", "Description", "Cost (NPR)"], 5);

/** The proposal's feasibility study: each kind a part of its own (CSIT's with the schedule as its Gantt chart). */
const feasibilityStudy = (withSchedule = false): Draft => ({
  title: "Feasibility Study",
  hint: `Whether the project can be built: with the tools and skills you have, by its users, within its budget${withSchedule ? " and in the time there is" : ""}.`,
  children: [
    { title: "Technical", hint: "The hardware, software and skills the project needs, and that you have them." },
    { title: "Operational", hint: "Whether its users will accept and use the system in their daily work." },
    {
      title: "Economic",
      hint: "What building and running the system costs against what it saves or earns.",
      blocks: [textBlock(), costTable()],
    },
    ...(withSchedule
      ? [
          {
            title: "Schedule",
            hint: "The project timeline as a Gantt chart: each phase, its weeks and some buffer.",
            blocks: [textBlock(), ganttFigure()],
          },
        ]
      : []),
  ],
});

/** The report's feasibility analysis: one part at the writer's deepest level, each kind a bold lead-in. */
const feasibilityAnalysis = (): Draft => ({
  title: "Feasibility Analysis",
  hint: "Technical, operational, economic and schedule feasibility, each under its lead-in, with the cost table and the Gantt chart.",
  blocks: [
    textBlock("**Technical:** \n\n**Operational:** \n\n**Economic:** "),
    costTable(),
    textBlock("**Schedule:** "),
    ganttFigure(),
  ],
});

/** The functional requirements with the use case diagram, then the non-functional ones. */
const requirementAnalysis = (hint: string): Draft => ({
  title: "Requirement Analysis",
  hint,
  blocks: [
    textBlock("**Functional Requirements:** "),
    figureOfUseCases(),
    textBlock("**Non Functional Requirements:** "),
  ],
});

const testing = (): Draft =>
  leadIn(
    "How the system was tested; a test case table for each kind.",
    [
      {
        title: "Test Cases for Unit Testing",
        hint: "Single functions and components, each with its expected and actual result.",
        blocks: [textBlock(), testCases()],
      },
      {
        title: "Test Cases for System Testing",
        hint: "The whole system working together, each case with its expected and actual result.",
        blocks: [textBlock(), { ...testCases(), caption: "System Test Cases" }],
      },
    ],
    "Testing",
  );

const literatureReview = (hint: string): Draft => ({
  title: "Literature Review",
  hint,
  blocks: [textBlock(), table("Comparison of Similar Systems", ["Feature", "System A", "System B", "This Project"], 4)],
});

const backgroundStudy = (): Draft => ({
  title: "Background Study",
  hint: "The theories, concepts and terms the project rests on: skip basic definitions and relate each to your project.",
});

/** The appendices: screenshots, the source code, then the supervisor's log on a page of its own. */
const appendix = (codeTitle: string, codeHint: string, logHint: string): Draft => ({
  title: "APPENDIX",
  unnumbered: true,
  hint: "Screenshots of the finished system, its major source code and the supervisor's log.",
  blocks: [],
  children: [
    {
      title: "Screenshots",
      hint: "The finished system's main screens, one figure each.",
      blocks: [figureBlock("Landing Page")],
    },
    { title: codeTitle, hint: codeHint },
    { title: "Supervisor Log File", hint: logHint, blocks: [supervisorLogBlock()] },
  ],
});

const reportReferences = (): Draft => ({
  title: "REFERENCES",
  unnumbered: true,
  hint: "The sources cited in the text, one per line, in IEEE style; they are numbered [1], [2], … for you.",
  blocks: [referencesBlock()],
});

const bibliography = (): Draft => ({
  title: "BIBLIOGRAPHY",
  unnumbered: true,
  hint: "Optional: books, articles and sites you studied but didn't cite. Delete this part if there are none.",
});

export function tuBcaProposal(): Draft[] {
  return [
    {
      title: "Introduction",
      hint: "Introduce the topic, the domain and what made you pick it, so a reader knows what follows.",
    },
    {
      title: "Problem Statement",
      hint: "The problem in the domain today and the gaps the current way of working leaves.",
    },
    objectives(),
    {
      title: "Methodology",
      hint: "How you will go from requirements to a finished design.",
      children: [
        {
          title: "Requirement Identification",
          hint: "How you will find out what the system must do.",
          children: [
            {
              title: "Study of Existing System",
              hint: "How the work is done today, and the strengths and weaknesses of similar systems.",
            },
            {
              title: "Requirement Collection",
              hint: "How the requirements are gathered (interviews, observation, documents) and what they are.",
              blocks: [textBlock(), figureOfUseCases()],
            },
          ],
        },
        feasibilityStudy(),
        {
          title: "High Level Design of System",
          hint: "The system flow chart, the methodology of the proposed system and how it will work.",
          blocks: [textBlock(), figureBlock("System Flow Chart")],
        },
      ],
    },
    {
      title: "Gantt Chart",
      hint: "The project timeline: each phase, its weeks and some buffer.",
      blocks: [textBlock(), ganttFigure()],
    },
    { title: "Expected Outcome", hint: "The deliverables: what will exist when the project is done." },
    {
      title: "References",
      hint: "One source per line, in IEEE style; they are numbered [1], [2], … for you.",
      blocks: [referencesBlock()],
    },
  ];
}

export function tuBcaReport(): Draft[] {
  return [
    leadIn(
      "A short lead-in to the chapter; the writing goes in the parts below.",
      [
        { title: "Introduction", hint: "The domain and what made you pick this project." },
        { title: "Problem Statement", hint: "The problem today and the gaps your system fills." },
        { ...objectives(), hint: "What the project set out to do, one bullet each." },
        { title: "Scope and Limitation", hint: "What the system covers, and what it leaves out." },
        { title: "Report Organization", hint: "One line per chapter on what it covers." },
      ],
      "Introduction",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        backgroundStudy(),
        literatureReview("Similar projects and other researchers' work, what they lack and how yours differs."),
      ],
      "Background Study and Literature Review",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        leadIn(
          "Requirements, feasibility and the data and process models.",
          [
            requirementAnalysis(
              "What the system does (a use case diagram or a list) and the limits it works within: speed, security, usability.",
            ),
            feasibilityAnalysis(),
            {
              title: "Data Modelling",
              hint: "The entities and their relationships, as an ER diagram.",
              blocks: [textBlock(), figureBlock("Entity Relationship Diagram")],
            },
            {
              title: "Process Modelling",
              hint: "How data moves through the system, as a data flow diagram.",
              blocks: [textBlock(), figureBlock("Data Flow Diagram")],
            },
          ],
          "System Analysis",
        ),
        leadIn(
          "The architecture, database, interfaces and physical data flow.",
          [
            {
              title: "Architectural Design",
              hint: "The parts of the system and how they talk to each other.",
              blocks: [textBlock(), figureBlock("System Architecture")],
            },
            {
              title: "Database Schema Design",
              hint: "The tables, their columns and keys, and how they relate.",
              blocks: [textBlock(), figureBlock("Database Schema")],
            },
            {
              title: "Interface Design",
              hint: "The main screens and how they connect: wireframes or an interface structure diagram.",
              blocks: [textBlock(), figureBlock("User Interface Wireframe")],
            },
            {
              title: "Physical DFD",
              hint: "The data flow diagram with the real files, programs and devices that carry out each process.",
              blocks: [textBlock(), figureBlock("Physical Data Flow Diagram")],
            },
          ],
          "System Design",
        ),
      ],
      "System Analysis and Design",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        leadIn(
          "How the system was built.",
          [
            {
              title: "Tools Used",
              hint: "The CASE tools, programming languages and database platforms, and why you chose them.",
            },
            {
              title: "Implementation Details of Modules",
              hint: "Each module's main procedures and functions, and what they do.",
            },
          ],
          "Implementation",
        ),
        testing(),
      ],
      "Implementation and Testing",
    ),
    leadIn(
      "A short lead-in to the chapter.",
      [
        {
          title: "Lesson Learnt / Outcome",
          hint: "What you learned building it, and what the finished system delivers.",
        },
        { title: "Conclusion", hint: "What the project achieved, in short." },
        { title: "Future Recommendations", hint: "What could be added or improved next." },
      ],
      "Conclusion and Future Recommendations",
    ),
    appendix(
      "Source Code",
      "The major parts of the source code, each with a line on what it does.",
      "On a page of its own: one row per visit to your supervisor, who signs the last column by hand.",
    ),
    reportReferences(),
    bibliography(),
  ];
}

/** The CSIT proposal: the same as the BCA's, with the schedule under the feasibility study and no separate Gantt chart. */
export function tuCsitProposal(): Draft[] {
  const [introduction, problem, goals, methodology, , outcome, references] = tuBcaProposal();
  const [identification, , design] = methodology.children!;
  const [existing, collection] = identification.children!;
  return [
    introduction,
    problem,
    goals,
    {
      ...methodology,
      children: [
        {
          ...identification,
          children: [
            {
              ...existing,
              title: "Study of Existing System / Literature Review",
              hint: "How the work is done today, and similar systems and research, with what they lack.",
            },
            {
              ...collection,
              title: "Requirement Analysis",
              hint: "What the system must do (with the use case diagram) and the limits it works within.",
              blocks: [
                textBlock("**Functional Requirements:** "),
                figureOfUseCases(),
                textBlock("**Non Functional Requirements:** "),
              ],
            },
          ],
        },
        feasibilityStudy(true),
        {
          ...design,
          hint: "The methodology of the proposed system, its flow charts or working mechanism, and the algorithms it uses.",
        },
      ],
    },
    outcome,
    references,
  ];
}

type CsitApproach = "structured" | "object-oriented";

/** CSIT's analysis: requirements, feasibility, then the models of the approach followed. */
function csitAnalysis(approach: CsitApproach): Draft {
  const models: Draft =
    approach === "structured"
      ? {
          title: "Analysis",
          hint: "Structured analysis: the data modelled as an ER diagram, the processes as data flow diagrams.",
          blocks: [
            textBlock("**Data Modelling:** "),
            figureBlock("Entity Relationship Diagram"),
            textBlock("**Process Modelling:** "),
            figureBlock("Data Flow Diagram"),
          ],
        }
      : {
          title: "Analysis",
          hint: "Object-oriented analysis: objects as class and object diagrams, behaviour as state and sequence diagrams, processes as activity diagrams.",
          blocks: [
            textBlock("**Object Modelling:** "),
            figureBlock("Class Diagram"),
            figureBlock("Object Diagram"),
            textBlock("**Dynamic Modelling:** "),
            figureBlock("State Diagram"),
            figureBlock("Sequence Diagram"),
            textBlock("**Process Modelling:** "),
            figureBlock("Activity Diagram"),
          ],
        };
  return leadIn(
    "A short lead-in to the chapter.",
    [
      leadIn(
        "Requirements, feasibility and the models of the system.",
        [
          requirementAnalysis(
            "What the system does (a use case diagram or use case descriptions) and the limits it works within: speed, security, usability.",
          ),
          feasibilityAnalysis(),
          models,
        ],
        "System Analysis",
      ),
    ],
    "System Analysis",
  );
}

/** CSIT's design, in the approach the analysis followed, then the algorithms. */
function csitDesign(approach: CsitApproach): Draft {
  const design: Draft =
    approach === "structured"
      ? {
          title: "Design",
          hint: "Structured design: the ER diagram turned into normalized relations, the forms and reports, the interface and dialogues.",
          blocks: [
            textBlock("**Database Design:** "),
            figureBlock("Database Schema"),
            textBlock("**Forms and Report Design:** "),
            textBlock("**Interface and Dialogue Design:** "),
            figureBlock("User Interface Wireframe"),
          ],
        }
      : {
          title: "Design",
          hint: "Object-oriented design: the analysis diagrams refined, then the component and deployment diagrams.",
          blocks: [
            textBlock("**Refinement of Class, Object, State, Sequence and Activity Diagrams:** "),
            figureBlock("Refined Class Diagram"),
            textBlock("**Component Diagram:** "),
            figureBlock("Component Diagram"),
            textBlock("**Deployment Diagram:** "),
            figureBlock("Deployment Diagram"),
          ],
        };
  return leadIn(
    "A short lead-in to the chapter.",
    [
      design,
      {
        title: "Algorithm Details",
        hint: "The main algorithms the system uses: how each works, step by step, and why you chose it.",
      },
    ],
    "System Design",
  );
}

/** The CSIT report: six chapters, then the references, bibliography and appendices, in the approach chosen. */
function tuCsitReport(approach: CsitApproach): Draft[] {
  const [introduction, background, , implementation, conclusion] = tuBcaReport();
  const [intro, problem, goals, scope, organization] = introduction.children!;
  const [study, review] = background.children!;
  const [, testing] = implementation.children!;
  const [, conclusionPart, recommendations] = conclusion.children!;
  return [
    {
      ...introduction,
      children: [
        intro,
        problem,
        goals,
        scope,
        {
          title: "Development Methodology",
          hint: "The development model you followed (e.g. agile, waterfall) and why.",
        },
        organization,
      ],
    },
    {
      ...background,
      children: [
        study,
        {
          ...review,
          hint: "Similar projects, and the theories and results of other researchers, with how yours differs.",
        },
      ],
    },
    csitAnalysis(approach),
    csitDesign(approach),
    {
      ...implementation,
      children: [
        leadIn(
          "How the system was built.",
          [
            {
              title: "Tools Used",
              hint: "The CASE tools, programming languages and database platforms, and why you chose them.",
            },
            {
              title: "Implementation Details of Modules",
              hint: "Each module's classes, procedures, functions, methods and algorithms, and what they do.",
            },
          ],
          "Implementation",
        ),
        testing,
        {
          title: "Result Analysis",
          hint: "What the tests and the running system show, and how well it meets the objectives.",
          blocks: [textBlock(), table("Test Summary Report", ["Test Type", "Total", "Passed", "Failed"], 3)],
        },
      ],
    },
    { ...conclusion, children: [conclusionPart, recommendations] },
    reportReferences(),
    bibliography(),
    appendix(
      "Source Code",
      "Snippets of the major source code components, each with a line on what it does.",
      "On a page of its own: one row per visit to your supervisor with their technical feedback, signed by hand in the last column.",
    ),
  ];
}

export const tuCsitReportStructured = () => tuCsitReport("structured");
export const tuCsitReportObjectOriented = () => tuCsitReport("object-oriented");
