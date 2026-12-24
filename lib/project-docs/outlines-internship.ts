import { figureBlock, referencesBlock, type TableBlock, tableBlock, textBlock, weekLogBlock } from "./model";
import type { Draft } from "./outline-draft";

/*
 * Pokhara University's BCA internship report, as its 2082 sample report lays it out (InternshipFormat-2082: a sample
 * report, not a rulebook): four chapters, "Chapter 1: Introduction" to "Chapter 4: Conclusion and Learning
 * Outcomes", the organization's details in tables, the weekly log a page per week, then the references and the
 * appendices' screenshots. The sample's eight weeks are a starting point: the number required isn't stated.
 */

/** A two-column table of labels and the values to fill in, as the sample's tables of details are. */
function detailsTable(caption: string, labels: string[]): TableBlock {
  const block = tableBlock(caption, 2, labels.length);
  block.rows = labels.map((label) => [label, ""]);
  return block;
}

/** How many weeks the outline starts with: the sample's eight. */
export const internshipWeeks = 8;

export function internshipGuidelines(): Draft[] {
  return [
    {
      title: "Introduction",
      hint: "A short lead-in at most; the writing goes in the parts below.",
      blocks: [],
      children: [
        {
          title: "Introduction",
          hint: "The internship in short: the organization, your role, the project, the technologies and what you learned.",
        },
        {
          title: "Problem Statement",
          hint: "The problem the work you did addresses, then how it does, and the key problems, as bullets.",
        },
        {
          title: "Objectives",
          hint: "The primary objective, then the specific ones, one bullet each starting “To …”.",
          blocks: [textBlock("- To ")],
        },
        {
          title: "Scope and Limitations",
          hint: "A short lead-in at most.",
          blocks: [],
          children: [
            {
              title: "Scope",
              hint: "The key features and your responsibilities, as bullets.",
              blocks: [textBlock("- ")],
            },
            {
              title: "Limitations",
              hint: "What limited the work: the time, the internship's scope.",
              blocks: [textBlock("- ")],
            },
          ],
        },
        {
          title: "Report Organization",
          hint: "That the report has four chapters, then one bullet per chapter: its title and a sentence on it.",
          blocks: [textBlock("- ")],
        },
      ],
    },
    {
      title: "Organization Details and Literature Review",
      hint: "A short lead-in at most.",
      blocks: [],
      children: [
        {
          title: "Introduction to Organization",
          hint: "Where it is, its history, what it specialises in, its mission and culture, its internship programme; then its contact details and your mentor's.",
          blocks: [
            textBlock(),
            detailsTable("Organization's Contact Information", [
              "Organization Name",
              "Address",
              "Working Domain",
              "Technologies Used",
              "Contact Number",
              "Email",
              "Website",
            ]),
            detailsTable("Mentor's Details", ["Mentor's Name", "Mentor's Email", "Mentor's Contact No"]),
          ],
        },
        {
          title: "Organizational Hierarchy",
          hint: "The roles in the organization, with its hierarchy chart.",
          blocks: [textBlock(), figureBlock("Organization Hierarchy")],
        },
        {
          title: "Working Domains of Organization",
          hint: "One bullet per domain: “Domain: what it does [n].”",
          blocks: [textBlock("- ")],
        },
        {
          title: "Description of Intern Department",
          hint: "The department you were in, your role (bullets), its methods and tools; then the internship's dates and hours.",
          blocks: [
            textBlock(),
            detailsTable("Duration of Internship", [
              "Internship Start Date",
              "Office Hours",
              "Working Days",
              "Position",
              "Mentor",
            ]),
          ],
        },
        {
          title: "Literature Review",
          hint: "What published work says about the field (author and year, with the reference number [n]), then similar systems, a paragraph each.",
        },
      ],
    },
    {
      title: "Internship Activities",
      hint: "A short lead-in at most.",
      blocks: [],
      children: [
        {
          title: "Roles and Responsibilities",
          hint: "A paragraph, then the key responsibilities: one bullet each, “Area: what you did [n].”",
        },
        {
          title: "Weekly Internship Log",
          hint: "One page per week: the week's date, then what you were responsible for, what you did and what you noticed, a point per line. Add or remove weeks to match your internship.",
          blocks: [],
          children: Array.from({ length: internshipWeeks }, (_, index) => ({
            title: `Week ${index + 1}`,
            blocks: [weekLogBlock()],
          })),
        },
        {
          title: "Description of the Project Involved During Internship",
          hint: "The project, its modules and your part in it, the key technologies and tools (bullets), and what it gave you.",
        },
        {
          title: "Tasks Performed",
          hint: "A short lead-in, then your tasks by kind, as bullets; a closing paragraph.",
          children: [
            { title: "Environment Setup and Project Familiarization", blocks: [textBlock("- ")] },
            { title: "Development and Database Management", blocks: [textBlock("- ")] },
            { title: "Testing and Debugging", blocks: [textBlock("- ")] },
            { title: "Documentation and Reporting", blocks: [textBlock("- ")] },
          ],
        },
      ],
    },
    {
      title: "Conclusion and Learning Outcomes",
      hint: "A short lead-in at most.",
      blocks: [],
      children: [
        {
          title: "Conclusion",
          hint: "The experience and its period, what you learned technically, the soft skills, and where it leaves you.",
        },
        {
          title: "Learning Outcomes",
          hint: "A sentence, then the parts below.",
          children: [
            { title: "Technical Skills Acquired", blocks: [textBlock("- ")] },
            { title: "Project Development Experience", blocks: [textBlock("- ")] },
            { title: "Professional Growth", blocks: [textBlock("- ")] },
          ],
        },
      ],
    },
    {
      title: "References",
      unnumbered: true,
      hint: "One source per line, in IEEE style (Author, “Title,” Publisher. [Online]. Available: URL. [Accessed …]); they are numbered [1], [2], … for you.",
      blocks: [referencesBlock()],
    },
    {
      title: "Appendices",
      unnumbered: true,
      hint: "Screenshots of what you built, one figure each, captioned with the page's name (Login Page, Admin Dashboard, …).",
      blocks: [figureBlock("Login Page")],
    },
  ];
}
