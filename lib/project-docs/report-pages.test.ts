import { describe, expect, test } from "bun:test";

import { plainText } from "./markup";
import { newStudent } from "./model";
import { defaultDetails } from "./outlines";
import {
  acceptanceRuns,
  approvalRuns,
  declarationRuns,
  declarationSignatures,
  type FixedRun,
  fulfillmentLines,
  parseAbbreviations,
} from "./report-pages";

const text = (runs: FixedRun[]) => runs.map((run) => run.text).join("");

function details() {
  return {
    ...defaultDetails("report"),
    title: "QueueUp",
    college: "Sample College",
    supervisor: "Ram Sharma",
    hod: "Sita Karki",
    students: [
      { ...newStudent(), name: "Asha Rai", regNo: "2024-1-53-0101", rollNo: "24530301" },
      { ...newStudent(), name: "Bikash Thapa", regNo: "", rollNo: "24530302" },
      { ...newStudent(), name: " ", regNo: "", rollNo: "" },
    ],
  };
}

describe("fixed report pages", () => {
  test("the declaration, worded for a team", () => {
    expect(text(declarationRuns(details()))).toBe(
      'We hereby declare that the project entitled "QueueUp" submitted to the Department of Computer Science, Sample College, is an original work carried out by us under the supervision of Ram Sharma, and has not been submitted elsewhere for the award of any other degree.',
    );
  });

  test("one student says I and me", () => {
    const solo = { ...details(), students: [details().students[0]] };
    const sentence = text(declarationRuns(solo));
    expect(sentence).toStartWith("I hereby declare");
    expect(sentence).toContain("carried out by me under");
    expect(text(acceptanceRuns(solo)[1])).toContain("the candidate's own research");
  });

  test("names join with commas and a final and, each bold", () => {
    const three = {
      ...details(),
      students: [...details().students.slice(0, 2), { ...newStudent(), name: "Chandra Gurung" }],
    };
    const runs = acceptanceRuns(three)[0];
    expect(text(runs)).toContain("submitted by Asha Rai, Bikash Thapa and Chandra Gurung has been");
    expect(runs.filter((run) => run.bold).map((run) => run.text)).toEqual([
      '"QueueUp"',
      "Asha Rai",
      "Bikash Thapa",
      "Chandra Gurung",
    ]);
  });

  test("students print A to Z, whatever order they were added in", () => {
    const shuffled = {
      ...details(),
      students: [{ ...newStudent(), name: "chandra Gurung", rollNo: "3" }, ...details().students.reverse()],
    };
    expect(text(acceptanceRuns(shuffled)[0])).toContain(
      "submitted by Asha Rai, Bikash Thapa and chandra Gurung has been",
    );
    expect(declarationSignatures(shuffled).map((lines) => lines[0].text)).toEqual([
      "Asha Rai",
      "Bikash Thapa",
      "chandra Gurung",
    ]);
    expect(text(approvalRuns(shuffled))).toContain(
      '"ASHA RAI: PU Reg. No.: 2024-1-53-0101, Exam Roll No.: 24530301, BIKASH THAPA',
    );
  });

  test("the approval lists each student with the numbers they have", () => {
    expect(text(approvalRuns(details()))).toContain(
      '"ASHA RAI: PU Reg. No.: 2024-1-53-0101, Exam Roll No.: 24530301, BIKASH THAPA: Exam Roll No.: 24530302"',
    );
  });

  test("missing details print as grey placeholders", () => {
    const empty = { ...defaultDetails("report"), supervisorDepartment: "" };
    const runs = declarationRuns(empty);
    expect(runs.filter((run) => run.blank).map((run) => run.text)).toEqual([
      "[Project title]",
      "[Department]",
      "[College]",
      "[Supervisor's name]",
    ]);
    expect(plainText(text(runs))).not.toContain(" , ");
    expect(declarationSignatures(empty)[0][0].blank).toBe(true);
  });
});

test("parseAbbreviations takes colons, tabs, dashes and plain spaces", () => {
  expect(
    parseAbbreviations(
      "API: Application Programming Interface\nDB\tDatabase\n- ER - Entity-Relationship\n\nUI / UX = User Interface\n3NF Third Normal Form\nSQL",
    ),
  ).toEqual([
    { short: "API", full: "Application Programming Interface" },
    { short: "DB", full: "Database" },
    { short: "ER", full: "Entity-Relationship" },
    { short: "UI / UX", full: "User Interface" },
    { short: "3NF", full: "Third Normal Form" },
    { short: "SQL", full: "" },
  ]);
});

test("parseAbbreviations takes a PDF list's leading abbreviation words as the short form", () => {
  expect(
    parseAbbreviations(
      "• UI / UX User Interface / User Experience\n• IoT Internet of Things\n• SaaS Software-as-a-Service\n• 3NF Third Normal Form",
    ),
  ).toEqual([
    { short: "UI / UX", full: "User Interface / User Experience" },
    { short: "IoT", full: "Internet of Things" },
    { short: "SaaS", full: "Software-as-a-Service" },
    { short: "3NF", full: "Third Normal Form" },
  ]);
});

test("fulfillmentLines breaks before a closing 'for the Degree of'", () => {
  expect(
    fulfillmentLines("A Project Report Submitted in Partial Fulfillment of the Requirements for the Degree of"),
  ).toEqual(["A Project Report Submitted in Partial Fulfillment of the Requirements", "for the Degree of"]);
  expect(fulfillmentLines("In partial fulfilment of the BCA")).toEqual(["In partial fulfilment of the BCA"]);
  expect(fulfillmentLines("  ")).toEqual([]);
});

test("a meaning that starts with capitals stays whole", () => {
  expect(parseAbbreviations("HTML HyperText Markup Language\nOOP Object-Oriented Programming")).toEqual([
    { short: "HTML", full: "HyperText Markup Language" },
    { short: "OOP", full: "Object-Oriented Programming" },
  ]);
});
