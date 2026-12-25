import { describe, expect, test } from "bun:test";

import { type FilePlace, isR2Key, isUnfiledKey, storedFileKey, storedFileName } from "./file-key";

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

test("keys are told apart by store and by whether they are filed", () => {
  expect(isR2Key("incoming/0b6c.pdf")).toBe(true);
  expect(isR2Key("IR3ubSktKe2utG0DWl5o0Dq2djsCUz6knyeJQH8rpEBIO5Tf")).toBe(false);
  expect(isUnfiledKey("incoming/0b6c.pdf")).toBe(true);
  expect(isUnfiledKey("submissions/0b6c.pdf")).toBe(true);
  expect(isUnfiledKey("pu/bca/numerical-method/papers/x.pdf")).toBe(false);
});
