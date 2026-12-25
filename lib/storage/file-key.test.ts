import { describe, expect, test } from "bun:test";

import { downloadName } from "@/components/site/download-name";

import { type FilePlace, isUnfiledKey, storedFileKey, storedFileName } from "./file-key";

const paper: FilePlace = {
  university: { slug: "pokhara-university", shortName: "PU" },
  program: { slug: "bca", shortName: null },
  schoolClass: null,
  subject: { slug: "numerical-method", name: "Numerical Method" },
  resource: {
    id: "da1e32f1-204b-40b3-9f21-d8c314e40aee",
    slug: "2023-fall-to-2026-spring",
    title: "2023 Fall to 2026 Spring",
    kind: "question_paper",
  },
};
const pdf = { mimeType: "application/pdf", kind: "pdf", position: 0 } as const;

describe("storedFileKey", () => {
  test("a paper's PDF sits under its university, program and subject", () => {
    expect(storedFileKey(paper, pdf)).toBe("pu/bca/numerical-method/papers/2023-fall-to-2026-spring-da1e32.pdf");
  });

  test("a note's scanned pages share a folder, numbered from 1", () => {
    const note: FilePlace = { ...paper, resource: { ...paper.resource, kind: "note", slug: "unit-3" } };
    expect(storedFileKey(note, { mimeType: "image/jpeg", kind: "image", position: 0 })).toBe(
      "pu/bca/numerical-method/notes/unit-3-da1e32/page-01.jpg",
    );
    expect(storedFileKey(note, { mimeType: "image/webp", kind: "image", position: 11 })).toBe(
      "pu/bca/numerical-method/notes/unit-3-da1e32/page-12.webp",
    );
  });

  test("a school subject sits under its class", () => {
    const school: FilePlace = {
      ...paper,
      university: null,
      program: null,
      schoolClass: { slug: "class-10" },
      subject: { slug: "science", name: "Science" },
      resource: { ...paper.resource, kind: "syllabus", slug: "syllabus" },
    };
    expect(storedFileKey(school, pdf)).toBe("neb/class-10/science/syllabus/syllabus-da1e32.pdf");
  });

  test("refuses a type that is never stored", () => {
    expect(() => storedFileKey(paper, { mimeType: "text/html", kind: "pdf", position: 0 })).toThrow();
  });
});

test("storedFileName matches the download button's name", () => {
  expect(storedFileName(paper, pdf)).toBe("numerical-method-2023-fall-to-2026-spring.pdf");
  expect(storedFileName(paper, { mimeType: "image/png", kind: "image", position: 1 })).toBe(
    "numerical-method-2023-fall-to-2026-spring-page-2.png",
  );
});

test("download names keep .NET, C# and C++ readable", () => {
  const named = (name: string, title = "Syllabus") => ({
    ...paper,
    subject: { slug: "x", name },
    resource: { ...paper.resource, title },
  });
  expect(storedFileName(named(".NET Technology"), pdf)).toBe("dotnet-technology-syllabus.pdf");
  expect(storedFileName(named("Web Development with ASP.NET Core"), pdf)).toBe(
    "web-development-with-asp-dotnet-core-syllabus.pdf",
  );
  expect(storedFileName(named("Programming in C#"), pdf)).toBe("programming-in-csharp-syllabus.pdf");
  expect(storedFileName(named("Object Oriented Programming in C++"), pdf)).toBe(
    "object-oriented-programming-in-cpp-syllabus.pdf",
  );
  // Plain C and words with "net" in them stay as they were.
  expect(storedFileName(named("C Programming"), pdf)).toBe("c-programming-syllabus.pdf");
  expect(storedFileName(named("Computer Network", "Internet basics"), pdf)).toBe(
    "computer-network-internet-basics.pdf",
  );
  expect(downloadName(".NET Technology", "2025 Fall", "x.pdf")).toBe("dotnet-technology-2025-fall.pdf");
});

test("keys are told apart by whether they are filed", () => {
  expect(isUnfiledKey("incoming/0b6c.pdf")).toBe(true);
  expect(isUnfiledKey("submissions/0b6c.pdf")).toBe(true);
  expect(isUnfiledKey("pu/bca/numerical-method/papers/x.pdf")).toBe(false);
});
