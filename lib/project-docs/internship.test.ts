import { describe, expect, test } from "bun:test";

import { findGaps } from "./checks";
import { hasContent } from "./edit";
import { documentCss, reportHtml } from "./html";
import {
  type Block,
  newStudent,
  projectDocSchema,
  reportLike,
  type Section,
  type WeekLogBlock,
  weekLogPoints,
} from "./model";
import { captionText, flattenSections, headingLabel, numberDoc, startsPage } from "./numbering";
import { carryDetails, defaultDetails, newDoc, outlineChoices, switchFormat } from "./outlines";
import { internshipWeeks } from "./outlines-internship";
import { mentorRecommendationRuns, reportFrontPages, supervisorRecommendationRuns } from "./report-pages";
import { layoutOf, offersKind, universities, wordingOf } from "./universities";

const text = (runs: { text: string }[]) => runs.map((run) => run.text).join("");

function internship() {
  const doc = newDoc("internship", "guidelines", defaultDetails("internship", "pu"));
  Object.assign(doc.details, {
    title: "Clinic Booking",
    college: "Sample College",
    role: "Web Developer",
    organization: "Acme Infosys",
    mentor: "Mr. Sample Mentor",
    mentorDesignation: "Managing Director",
    supervisor: "Ms. Sample Supervisor",
    place: "Butwal",
  });
  doc.details.students = [{ ...newStudent(), name: "Sita Rai", regNo: "2021-1-53-0431", rollNo: "21530123" }];
  return doc;
}

function find(sections: Section[], title: string): Section {
  for (const section of sections) {
    if (section.title === title) return section;
    const inner = section.children.length ? find(section.children, title) : undefined;
    if (inner) return inner;
  }
  return undefined as unknown as Section;
}

const blocksOf = (sections: Section[]): Block[] =>
  sections.flatMap((section) => [...section.blocks, ...blocksOf(section.children)]);

describe("the internship report", () => {
  test("is a kind of its own, laid out like a report", () => {
    expect(reportLike("internship")).toBe(true);
    expect(reportLike("report")).toBe(true);
    expect(reportLike("proposal")).toBe(false);
  });

  test("only Pokhara's BCA has one; other formats start from its layout and outline", () => {
    expect(offersKind("pu", "internship")).toBe(true);
    expect(offersKind("pu-bcsit", "internship")).toBe(false);
    expect(offersKind("tu-bca", "internship")).toBe(false);
    expect(offersKind("tu-bca", "report")).toBe(true);
    expect(layoutOf("tu-bca", "internship")).toBe(universities.pu.internship!.layout);
    expect(layoutOf("pu", "report")).toBe(universities.pu.layout);
    expect(outlineChoices("pu", "internship").map((choice) => choice.label)).toEqual(["University guidelines"]);
    expect(outlineChoices("tu-bca", "internship")).toEqual(outlineChoices("pu", "internship"));
  });

  test("a new one starts in the internship's wording, with the college's logo, and parses", () => {
    const doc = internship();
    expect(doc.details.documentLabel).toBe("AN INTERNSHIP REPORT");
    expect(doc.details.fulfillment).toBe("In partial fulfillment of the requirement for the degree of");
    expect(doc.details.degree).toBe("Bachelor of Computer Application (BCA)");
    expect(doc.details.logoSource).toBe("own");
    expect(projectDocSchema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  test("details carried over from the report take the internship's wording; the report's come back", () => {
    const report = newDoc("report", "guidelines", defaultDetails("report", "pu"));
    report.details.title = "Clinic Booking";
    const carried = carryDetails(report.details, "internship");
    expect(carried.title).toBe("Clinic Booking");
    expect(carried).toMatchObject(wordingOf("pu", "internship"));
    expect(carried.logoSource).toBe("own");
    expect(carryDetails(carried, "report")).toMatchObject(universities.pu.wording.report);
    // Moved into a format without one, the untouched wording stays the internship's.
    expect(switchFormat(carried, "internship", "tu-bca").degree).toBe(carried.degree);
  });

  test("the outline has the sample's four chapters, then the references and appendices unnumbered", () => {
    const { sections } = numberDoc(internship());
    expect(sections.map((section) => headingLabel(section, "internship", "pu"))).toEqual([
      "Chapter 1: Introduction",
      "Chapter 2: Organization Details and Literature Review",
      "Chapter 3: Internship Activities",
      "Chapter 4: Conclusion and Learning Outcomes",
      "References",
      "Appendices",
    ]);
    expect(sections[0].children.map((section) => `${section.number} ${section.title}`)).toEqual([
      "1.1 Introduction",
      "1.2 Problem Statement",
      "1.3 Objectives",
      "1.4 Scope and Limitations",
      "1.5 Report Organization",
    ]);
    expect(sections[2].children[3].children.map((section) => section.number)).toEqual([
      "3.4.1",
      "3.4.2",
      "3.4.3",
      "3.4.4",
    ]);
    for (const section of sections) expect(startsPage(section, "internship")).toBe(true);
  });

  test("its tables and the hierarchy have the sample's rows and are counted across the report", () => {
    const doc = internship();
    const { captions } = numberDoc(doc);
    const tables = blocksOf(doc.sections).filter((block) => block.type === "table");
    expect(tables.map((block) => captionText(captions.get(block.id)!, block.caption, "internship"))).toEqual([
      "Table 1: Organization's Contact Information",
      "Table 2: Mentor's Details",
      "Table 3: Duration of Internship",
    ]);
    expect(tables[0].rows.map((row) => row[0])).toEqual([
      "Organization Name",
      "Address",
      "Working Domain",
      "Technologies Used",
      "Contact Number",
      "Email",
      "Website",
    ]);
    expect(tables[1].rows.map((row) => row[0])).toEqual(["Mentor's Name", "Mentor's Email", "Mentor's Contact No"]);
    expect(tables[2].rows.map((row) => row[0])).toEqual([
      "Internship Start Date",
      "Office Hours",
      "Working Days",
      "Position",
      "Mentor",
    ]);
    const hierarchy = find(doc.sections, "Organizational Hierarchy").blocks.find((block) => block.type === "figure")!;
    expect(captions.get(hierarchy.id)).toBe("Figure 1");
    // The project report still counts by chapter.
    const report = newDoc("report", "guidelines", defaultDetails("report", "pu"));
    expect([...numberDoc(report).captions.values()][0]).toMatch(/^(Figure|Table) \d+\.\d+$/);
  });

  test("the weekly log is a page per week, unnumbered, each with a week log", () => {
    const doc = internship();
    const log = find(doc.sections, "Weekly Internship Log");
    expect(log.children).toHaveLength(internshipWeeks);
    const { sections } = numberDoc(doc);
    const weeks = flattenSections(sections).filter((section) => section.title.startsWith("Week "));
    expect(weeks.map((section) => headingLabel(section, "internship", "pu"))).toEqual(
      Array.from({ length: internshipWeeks }, (_, index) => `Week ${index + 1}`),
    );
    for (const week of weeks) {
      expect(week.number).toBe("");
      expect(week.blocks.map((block) => block.type)).toEqual(["weekLog"]);
      expect(startsPage(week, "internship")).toBe(true);
    }
    // The section after the log keeps its number.
    expect(find(sections, "Description of the Project Involved During Internship")).toMatchObject({ number: "3.3" });
  });

  test("a week log's points are its lines, without typed bullets", () => {
    expect(weekLogPoints("- Set up the repo\n\n• Read the docs\n  * Met the team  \n")).toEqual([
      "Set up the repo",
      "Read the docs",
      "Met the team",
    ]);
  });

  test("a week counts as written once any of its fields is", () => {
    const week = find(internship().sections, "Week 1");
    expect(hasContent(week)).toBe(false);
    (week.blocks[0] as WeekLogBlock).activities = "Built the login page";
    expect(hasContent(week)).toBe(true);
  });

  test("the front pages: both recommendations, then the sample's order, without the report's approval pages", () => {
    const doc = internship();
    doc.abbreviations = "API: Application Programming Interface";
    expect(reportFrontPages(doc, { figures: true, tables: true })).toEqual([
      "mentorRecommendation",
      "supervisorRecommendation",
      "acknowledgement",
      "abstract",
      "contents",
      "figures",
      "tables",
      "abbreviations",
    ]);
    expect(reportFrontPages(doc, { figures: false, tables: true })).not.toContain("figures");
  });

  test("the recommendations name the student, the title and the organization", () => {
    const { details } = internship();
    expect(text(mentorRecommendationRuns(details))).toBe(
      'I hereby recommend that this internship report prepared under my mentorship by Sita Rai entitled "Clinic Booking" at Acme Infosys in partial fulfillment of the requirements for the degree of Bachelor of Computer Application (BCA) be processed for the evaluation.',
    );
    expect(text(supervisorRecommendationRuns(details))).toContain("under my supervision by Sita Rai");
  });

  test("the gaps ask for the internship's details, not the project report's", () => {
    const messages = findGaps(newDoc("internship")).map((gap) => gap.message);
    expect(messages).toContain("Add your role at the organization");
    expect(messages).toContain("Add the organization's name");
    expect(messages).toContain("Add your mentor's name");
    expect(messages).toContain("Write the acknowledgement");
    expect(messages).toContain("List the abbreviations");
    expect(messages).toContain("Week 1 is empty");
    expect(messages).not.toContain("Add the Head of Department's name");
  });
});

describe("the internship report's preview", () => {
  test("prints the sample's cover", () => {
    const html = reportHtml(internship(), new Map());
    expect(html).toContain('AN INTERNSHIP REPORT AS "WEB DEVELOPER" AT ACME INFOSYS');
    expect(html).toContain("Submitted to:");
    expect(html).toContain("Reg. No. : 2021-1-53-0431");
    expect(html).toContain("Symbol No: 21530123");
    expect(html).toContain("Butwal");
    expect(html).not.toContain("Letter of Approval");
    expect(html).not.toContain("Student Declaration");
  });

  test("the recommendations are unnumbered and out of the contents; the lists share a page", () => {
    const html = reportHtml(internship(), new Map());
    expect(html).toContain('<section class="pd-unnumbered" id="f-mentorRecommendation">');
    expect(html).toContain('<section class="pd-unnumbered" id="f-supervisorRecommendation">');
    const contents = html.slice(html.indexOf('id="f-contents"'), html.indexOf('id="f-figures"'));
    expect(contents).toContain("Acknowledgement");
    expect(contents).toContain("List of Figures");
    expect(contents).not.toContain("Recommendation");
    expect(contents).toContain("Week 3");
    const lists = html.slice(html.indexOf('id="f-figures"'));
    const page = lists.slice(0, lists.indexOf("</section>"));
    expect(page).toContain("List of Figures");
    expect(page).toContain('id="f-tables"');
  });

  test("a week prints the names, the date and each list a point per row", () => {
    const doc = internship();
    Object.assign(find(doc.sections, "Week 1").blocks[0], {
      date: "2025-05-25",
      responsibilities: "Set up the project\nRead the code",
    });
    const html = reportHtml(doc, new Map());
    expect(html).toContain("<strong>Company: </strong>Acme Infosys");
    expect(html).toContain("<strong>Date: </strong>2025-05-25");
    expect(html).toContain(
      '<table class="pd-week"><tbody><tr><td><span class="pd-week-bullet">•</span>Set up the project</td></tr><tr>',
    );
    expect(html).toContain("[Activities, a point per line]");
  });

  test("captions keep their colon; headings and captions are plain, page numbers at the right", () => {
    const html = reportHtml(internship(), new Map());
    expect(html).toContain("Table 1: Organization&#39;s Contact Information");
    const css = documentCss("internship", "pu");
    expect(css).toContain("@bottom-right");
    expect(css).not.toContain("@bottom-center");
    expect(css).toContain(".pd-doc.pd-report h2, .pd-doc.pd-report h3");
    expect(documentCss("report", "pu")).toContain("@bottom-center");
  });

  test("abbreviations print in two columns", () => {
    const doc = internship();
    doc.abbreviations = "API: Application Programming Interface";
    expect(reportHtml(doc, new Map())).toContain(
      '<table class="pd-abbr-columns"><tbody><tr><td>API</td><td>Application Programming Interface</td></tr>',
    );
  });
});
