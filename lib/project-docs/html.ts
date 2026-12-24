import { type Paragraph, parseInline, parseReferences, parseText, plainText } from "./markup";
import {
  type Block,
  type Details,
  type DocKind,
  type Gantt,
  type ProjectDoc,
  reportLike,
  studentNumbers,
  studentsInOrder,
  weekLogPoints,
} from "./model";
import {
  captionList,
  captionText,
  flattenSections,
  headingLabel,
  type NumberedSection,
  numberDoc,
  startsPage,
} from "./numbering";
import { ganttRows, ganttUnitNames } from "./gantt";
import { drawingOf, svgDataUrl } from "./canvas";
import { drawUseCases, scaledSize } from "./use-case";
import { figureSize } from "./images";
import {
  type DocListStyles,
  isBullet,
  joinTouchingLists,
  levelMarker,
  levelStyle,
  type ListStyle,
  listStart,
  listStylesOf,
} from "./list-style";
import { coverLogoId, logoSourceOf } from "./logos";
import { type Layout, layoutOf, textWidthInches, type UniversityKey, universityOf } from "./universities";
import {
  acceptanceRuns,
  acknowledgementSignature,
  approvalRuns,
  approvingSignatures,
  declarationRuns,
  declarationSignatures,
  evaluatedRuns,
  type FixedRun,
  type FrontPage,
  frontTitleOf,
  frontTitles,
  fulfillmentLines,
  hodSignature,
  internshipSupervisorSignature,
  letterHeading,
  mentorRecommendationRuns,
  mentorSignature,
  parseAbbreviations,
  proposalHasAbstract,
  recommendationRuns,
  recommendingSignature,
  reportFrontPages,
  type Signature,
  supervisorLogNames,
  supervisorLogSignatures,
  supervisorRecommendationRuns,
  supervisorSignature,
  unnumberedFrontPages,
  weekLogNames,
} from "./report-pages";

/*
 * The proposal and the report as HTML + CSS for the paged preview (pagedjs
 * splits it into A4 pages; the browser's "Save as PDF" prints them). Same
 * rules as the Word file (docx.ts): A4, margins 1" with the format's binding
 * margin on the left (universities.ts), Times New Roman, titles 16pt,
 * sub-titles 14pt, body 12pt justified at 1.5 lines.
 *
 * pagedjs adds this CSS to the whole page, so every rule is scoped under
 * .pd-doc; @page rules only reach the pages pagedjs draws.
 */

/** An image as the preview shows it: an object URL and its natural size. */
export type PreviewImage = { url: string; width: number; height: number };
export type PreviewImages = ReadonlyMap<string, PreviewImage>;

const escapeMap: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (char) => escapeMap[char]);
}

function runsHtml(runs: FixedRun[]) {
  return runs
    .map((run) => {
      let html = escapeHtml(run.text);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      if (run.blank) html = `<span class="pd-blank">${html}</span>`;
      return html;
    })
    .join("");
}

/**
 * Paragraphs and lists; every list in the document's list style (`style`), whatever marker it was typed with,
 * `depth` lists down. The marker hangs in the margin, so an item split across two pages goes on at the same indent.
 */
function paragraphsHtml(paragraphs: Paragraph[], style: ListStyle, depth = 0): string {
  return joinTouchingLists(paragraphs)
    .map((paragraph) => {
      if (paragraph.kind === "paragraph") return `<p>${runsHtml(paragraph.runs)}</p>`;
      const level = levelStyle(style, depth);
      const tag = isBullet(level) ? "ul" : "ol";
      const start = listStart(paragraph);
      const items = paragraph.items.map((item, index) => {
        const rest = item.children.length ? paragraphsHtml(item.children, style, depth + 1) : "";
        return `<li data-marker="${escapeHtml(levelMarker(level, index, start))}"><p class="pd-li">${runsHtml(item.runs)}</p>${rest}</li>`;
      });
      return `<${tag}>${items.join("")}</${tag}>`;
    })
    .join("");
}

/** A table's own text size, when the student made it smaller: its cells follow (in em). */
const textSizeStyle = (points: number | undefined) => (points ? ` style="font-size:${points}pt"` : "");

/** A Gantt chart as a table: the task names, then a column per week with the weeks each runs in shaded. */
function ganttHtml(gantt: Gantt, textSize?: number) {
  const periods = Array.from({ length: gantt.periods }, (_, index) => index + 1);
  const rows = ganttRows(gantt)
    .map((row) => {
      const cells = periods
        .map((period) =>
          period >= row.start && period <= row.end
            ? `<td class="pd-bar" style="background:#${row.fill}"></td>`
            : "<td></td>",
        )
        .join("");
      return `<tr class="${row.step ? "pd-gantt-step" : "pd-gantt-task"}"><td class="pd-gantt-name" data-gantt-task="${escapeHtml(row.task.id)}">${escapeHtml(row.task.name)}</td>${cells}</tr>`;
    })
    .join("");
  return (
    `<table class="pd-gantt"${textSizeStyle(textSize)}><colgroup><col class="pd-gantt-names">${periods.map(() => "<col>").join("")}</colgroup>` +
    `<thead><tr><th rowspan="2" class="pd-gantt-name">Task</th><th colspan="${gantt.periods}">${ganttUnitNames[gantt.unit].plural}</th></tr>` +
    `<tr>${periods.map((period) => `<th>${period}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`
  );
}

/** Cells by row, the first row the bold header. */
function tableHtml(rows: string[][], textSize?: number) {
  const columns = Math.max(...rows.map((row) => row.length));
  const pad = (row: string[]) => [...row, ...Array.from({ length: columns - row.length }, () => "")];
  const [head, ...body] = rows;
  const cells = (row: string[], tag: "th" | "td") =>
    `<tr>${pad(row)
      .map((cell) => `<${tag}>${runsHtml(parseInline(cell.replace(/\s*\n\s*/g, " ")))}</${tag}>`)
      .join("")}</tr>`;
  return `<table${textSizeStyle(textSize)}><thead>${cells(head, "th")}</thead><tbody>${body.map((row) => cells(row, "td")).join("")}</tbody></table>`;
}

/** `details` give a use case diagram's system its name when the diagram doesn't, and the supervisor log its names. */
function blockHtml(
  block: Block,
  label: string | undefined,
  images: PreviewImages,
  kind: DocKind,
  style: ListStyle,
  details: Details,
) {
  const { title } = details;
  switch (block.type) {
    case "text":
      return paragraphsHtml(parseText(block.text), style);
    case "references":
      return parseReferences(block.text)
        .map((runs, index) => `<p class="pd-ref">[${index + 1}] ${runsHtml(runs)}</p>`)
        .join("");
    case "figure": {
      const caption = `<figcaption>${escapeHtml(captionText(label ?? "Figure", block.caption, kind))}</figcaption>`;
      const image = block.imageId ? images.get(block.imageId) : undefined;
      const id = `id="b-${escapeHtml(block.id)}"`;
      if (block.gantt)
        return `<figure class="pd-figure pd-gantt-figure" ${id}>${ganttHtml(block.gantt, block.textSize)}${caption}</figure>`;
      // The pages' resize handles (paged-preview.tsx) size what the figure shows: a picture by its share of the text
      // width, a drawn diagram by its share of its full size.
      const drawing = drawingOf(block);
      const scaled = `${id} data-resize="scale" data-percent="${block.scale ?? 100}"`;
      if (drawing) {
        // Drawn on the canvas: its SVG as an image (lib/project-docs/canvas.ts says why not as markup).
        const { width, height } = scaledSize(drawing, block.scale);
        return `<figure class="pd-figure pd-diagram-figure" ${scaled}><img src="${escapeHtml(svgDataUrl(drawing.svg))}" width="${width}" height="${height}" alt="">${caption}</figure>`;
      }
      if (block.diagram?.kind === "useCase")
        return `<figure class="pd-figure pd-diagram-figure" ${scaled}>${drawUseCases(block.diagram, title, block.scale).svg}${caption}</figure>`;
      if (!image) {
        return `<figure class="pd-figure" ${id}><p class="pd-missing">[Image for ${escapeHtml(label ?? "this figure")} goes here]</p>${caption}</figure>`;
      }
      const size = figureSize(image, block.width, textWidthInches(layoutOf(details, kind)));
      return `<figure class="pd-figure" ${id} data-resize="width" data-percent="${block.width}"><img src="${escapeHtml(image.url)}" width="${size.width}" height="${size.height}" alt="">${caption}</figure>`;
    }
    case "table":
      return (
        `<p class="pd-caption pd-table-caption" id="b-${escapeHtml(block.id)}">${escapeHtml(captionText(label ?? "Table", block.caption, kind))}</p>` +
        tableHtml(block.rows, block.textSize)
      );
    case "supervisorLog":
      return (
        supervisorLogNames(details)
          .map((runs, index) => `<p class="pd-log-name${index === 0 ? " pd-log-first" : ""}">${runsHtml(runs)}</p>`)
          .join("") +
        tableHtml(block.rows) +
        `<div class="pd-log-signs">${supervisorLogSignatures(details)
          .map((lines) => signatureHtml(lines, "pd-sign pd-sign-wide"))
          .join("")}</div>`
      );
    case "weekLog":
      return weekLogHtml(block, details);
  }
}

/** The weekly log's three lists, as the sample heads them. */
const weekLogLists = [
  ["responsibilities", "Responsibilities"],
  ["activities", "Activities"],
  ["observations", "Observations"],
] as const;

/** A week of the internship's log: the names, the date, then each list as a one-column table, a point per row. */
function weekLogHtml(block: Extract<Block, { type: "weekLog" }>, details: Details) {
  const date = block.date.trim();
  const names = [
    ...weekLogNames(details),
    [
      { text: "Date: ", bold: true, italic: false },
      date ? { text: date, bold: false, italic: false } : { text: "[Date]", bold: false, italic: false, blank: true },
    ],
  ]
    .map((runs) => `<p class="pd-week-name">${runsHtml(runs)}</p>`)
    .join("");
  const lists = weekLogLists
    .map(([key, label]) => {
      const points = weekLogPoints(block[key]);
      const rows = points.length
        ? points.map(
            (point) => `<tr><td><span class="pd-week-bullet">•</span>${runsHtml(parseInline(point))}</td></tr>`,
          )
        : [`<tr><td><span class="pd-blank">[${label}, a point per line]</span></td></tr>`];
      return `<p class="pd-week-label"><strong>${label}:</strong></p><table class="pd-week"><tbody>${rows.join("")}</tbody></table>`;
    })
    .join("");
  return names + lists;
}

function sectionHtml(
  section: NumberedSection,
  captions: Map<string, string>,
  images: PreviewImages,
  kind: DocKind,
  lists: DocListStyles,
  details: Details,
): string {
  const tag = `h${section.depth + 1}`;
  // The report's chapters (and REFERENCES, APPENDIX) start a new page with the title centred; the proposal's References
  // starts a new page as it is.
  // A week of the internship's log starts a page too, its heading left-aligned like the sample's.
  const week = section.blocks.some((block) => block.type === "weekLog");
  const chapter = startsPage(section, kind)
    ? reportLike(kind) && !week
      ? ` class="pd-chapter"`
      : ` class="pd-new-page"`
    : "";
  const heading = `<${tag} id="s-${escapeHtml(section.id)}"${chapter}>${escapeHtml(headingLabel(section, kind, details.university))}</${tag}>`;
  const style = lists.objectivesIds.has(section.id) ? lists.objectives : lists.document;
  const blocks = section.blocks
    .map((block) => ({ block, html: blockHtml(block, captions.get(block.id), images, kind, style, details) }))
    .filter((entry) => entry.html);
  const children = section.children.map((child) => sectionHtml(child, captions, images, kind, lists, details)).join("");
  // A heading followed straight away by a figure or a table (up to about a page) moves to the next page with it, rather
  // than staying alone at the bottom of this one. Chapters start a page anyway.
  const first = blocks[0]?.block;
  const keep = !chapter && first && (first.type === "figure" || (first.type === "table" && first.rows.length <= 15));
  const head = keep ? `<div class="pd-keep">${heading}${blocks[0].html}</div>` : heading + (blocks[0]?.html ?? "");
  return (
    head +
    blocks
      .slice(1)
      .map((entry) => entry.html)
      .join("") +
    children
  );
}

/*
 * Where an empty detail would go, shown in the preview only: grey, in square brackets. Printing hides
 * them (the .pd-placeholder rule in paged-preview.tsx) and the Word file never has them.
 */
function placeholder(label: string, className = "") {
  return `<p class="${`pd-placeholder ${className}`.trim()}">[${escapeHtml(label)}]</p>`;
}

/** A cover line: the text, or its placeholder when the text is empty. */
function coverLine(text: string, label: string, className = "") {
  return text.trim() ? `<p class="${className}">${escapeHtml(text.trim())}</p>` : placeholder(label, className);
}

/** The cover's students, A to Z. With none filled in, one example of each line shows where they go. */
function coverStudents(details: Details, nameClass: string) {
  const { short } = universityOf(details);
  const numbersLabel = `${short} Reg. No., Exam Roll No.`;
  const filled = studentsInOrder(details.students).filter(
    (student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim(),
  );
  if (filled.length === 0) return placeholder("Student name", nameClass) + placeholder(numbersLabel);
  return filled
    .map((student) => {
      const numbers = studentNumbers(short, student.regNo, student.rollNo);
      return (
        (student.name.trim()
          ? `<p class="${nameClass}">${escapeHtml(student.name.trim().toUpperCase())}</p>`
          : placeholder("Student name", nameClass)) +
        (numbers ? `<p class="">${escapeHtml(numbers)}</p>` : placeholder(numbersLabel))
      );
    })
    .join("");
}

/** The logo's place when the student picked their own image but hasn't added it yet. */
function logoPlaceholder(details: Details, height: number) {
  if (logoSourceOf(details) !== "own") return "";
  return `<div class="pd-placeholder pd-logo-placeholder" style="height:${height}px;width:${height}px">[College logo]</div>`;
}

function coverHtml(details: Details, images: PreviewImages) {
  const line = coverLine;
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  // About 1.6 in tall, like the approved cover.
  const logoHtml = logo
    ? `<img class="pd-logo" src="${escapeHtml(logo.url)}" height="154" width="${Math.round((154 * logo.width) / Math.max(logo.height, 1))}" alt="">`
    : logoPlaceholder(details, 154);
  const students = coverStudents(details, "");
  // Groups spread down the page (flex, space-between), like the approved covers.
  const groups = [
    line(details.college, "College", "pd-big") + line(details.collegeAddress, "College address", "pd-bold"),
    logoHtml,
    `<p class="pd-bold">Affiliated To:</p>${line(universityOf(details).name, "University", "pd-big")}${line(details.department, "Department")}`,
    line(details.documentLabel, "Line above the title") +
      (details.title.trim()
        ? `<p class="pd-bold">"${escapeHtml(plainText(details.title).trim())}"</p>`
        : placeholder("Project title", "pd-bold")),
    `<p class="pd-bold">Submitted To:</p>${line(details.submittedTo, "Submitted to")}${line(details.fulfillment, "Fulfilment line", "pd-italic")}${line(details.degree, "Degree")}`,
    `<p class="pd-bold">Submitted By:</p>${students}`,
    line(details.date, "Date", "pd-bold"),
  ];
  return `<section class="pd-cover">${groups
    .filter(Boolean)
    .map((group) => `<div>${group}</div>`)
    .join("")}</section>`;
}

/** A contents entry: the text, dot leaders, and the page number numberContents fills in. */
function tocEntry(href: string, text: string, className: string) {
  return `<a class="${className}" href="#${escapeHtml(href)}"><span>${escapeHtml(text)}</span><span class="pd-dots"></span></a>`;
}

function tocHtml(
  sections: NumberedSection[],
  kind: DocKind,
  university: UniversityKey,
  front: { id: string; title: string }[] = [],
) {
  return `<section class="pd-front pd-toc" id="f-contents"><p class="pd-front-title pd-center">${frontTitles.contents}</p>
    ${front.map((page) => tocEntry(page.id, page.title, "pd-toc-1")).join("")}
    ${flattenSections(sections)
      // What's under an unnumbered part (the appendix's pages) isn't listed: the approved report's contents ends at APPENDIX.
      .filter(
        (section) => section.depth === 1 || section.number || section.blocks.some((block) => block.type === "weekLog"),
      )
      .map((section) => tocEntry(`s-${section.id}`, headingLabel(section, kind, university), `pd-toc-${section.depth}`))
      .join("")}
  </section>`;
}

const romanDigits: [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

/** 4 → "iv", the way the report numbers its front pages. */
export function roman(number: number) {
  let rest = number;
  let out = "";
  for (const [value, digits] of romanDigits) {
    while (rest >= value) {
      out += digits;
      rest -= value;
    }
  }
  return out;
}

/**
 * Writes each contents (and list of figures/tables) entry's page number
 * once pagedjs has laid out the pages, as the page prints it: body pages
 * 1, 2, …; the report's front pages i, ii, … The numbers are short and
 * right-aligned, so filling them in doesn't move anything.
 */
export function numberContents(pages: HTMLElement) {
  const bodyPages = [...pages.querySelectorAll(".pagedjs_body_page")];
  const frontPages = [...pages.querySelectorAll(".pagedjs_front_page, .pagedjs_approval_page")];
  for (const link of pages.querySelectorAll<HTMLAnchorElement>(".pd-toc a[href^='#']")) {
    const target = pages.querySelector(`[id="${CSS.escape(link.getAttribute("href")!.slice(1))}"]`);
    const page = target?.closest(".pagedjs_page");
    const body = page ? bodyPages.indexOf(page) : -1;
    const front = page ? frontPages.indexOf(page) : -1;
    link.dataset.page = body >= 0 ? String(body + 1) : front >= 0 ? roman(front + 1) : "";
  }
}

export function proposalHtml(doc: ProjectDoc, images: PreviewImages) {
  const { sections, captions } = numberDoc(doc);
  const lists = listStylesOf(doc);
  const tribhuvan = universityOf(doc.details).layout.pages === "tribhuvan";
  return `<div class="pd-doc">
    ${tribhuvan ? tribhuvanCoverHtml(doc.details, images) : coverHtml(doc.details, images)}
    ${proposalHasAbstract(doc) ? `<section class="pd-front" id="f-abstract"><p class="pd-front-title pd-center">Abstract</p>${paragraphsHtml(parseText(doc.abstract), lists.document) || placeholder("Abstract: write it in the Abstract box")}</section>` : ""}
    ${tocHtml(sections, "proposal", doc.details.university)}
    <section class="pd-body">${sections.map((section) => sectionHtml(section, captions, images, "proposal", lists, doc.details)).join("")}</section>
  </div>`;
}

/** The report's cover, laid out like the approved report's. */
function reportCoverHtml(details: Details, images: PreviewImages) {
  const line = (text: string, className = "") =>
    text.trim() ? `<p class="${className}">${escapeHtml(text.trim())}</p>` : "";
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  // About 1.05 in tall, like the approved report's.
  const logoHtml = logo
    ? `<img class="pd-logo" src="${escapeHtml(logo.url)}" height="101" width="${Math.round((101 * logo.width) / Math.max(logo.height, 1))}" alt="">`
    : logoPlaceholder(details, 101);
  const students = coverStudents(details, "pd-bold");
  const title = plainText(details.title).trim();
  const fulfillment = fulfillmentLines(details.fulfillment);
  const groups = [
    coverLine(universityOf(details).name.toUpperCase(), "University", "pd-big") +
      coverLine(details.faculty, "Faculty", "pd-medium") +
      coverLine(details.college, "College", "pd-medium"),
    logoHtml,
    (title
      ? `<p class="pd-bold pd-italic">"${escapeHtml(title)}"</p>`
      : placeholder("Project title", "pd-bold pd-italic")) +
      (fulfillment.length ? fulfillment.map((text) => line(text)).join("") : placeholder("Fulfilment line")) +
      coverLine(details.degree, "Degree", "pd-bold pd-gap"),
    `${line("Submitted By:")}${students}`,
    details.supervisor.trim()
      ? `${line("Under the Supervision of")}${line(details.supervisor, "pd-bold")}${coverLine(details.supervisorDepartment, "Supervisor's department")}`
      : // No supervisor yet: the whole block is a placeholder, so the printed cover doesn't keep a lone "Under the Supervision of".
        `<p class="pd-placeholder">Under the Supervision of</p>${placeholder("Supervisor", "pd-bold")}${
          details.supervisorDepartment.trim()
            ? `<p class="pd-placeholder">${escapeHtml(details.supervisorDepartment.trim())}</p>`
            : placeholder("Supervisor's department")
        }`,
    coverLine(details.date, "Date"),
  ];
  return `<section class="pd-cover pd-report-cover">${groups
    .filter(Boolean)
    .map((group) => `<div>${group}</div>`)
    .join("")}</section>`;
}

/**
 * Tribhuvan University's cover, laid out as its specimen: the university and
 * the faculty, the emblem, the title in capitals over "A PROJECT REPORT" (or
 * PROPOSAL), whom it's submitted to, the degree, the students, the date and
 * the supervisor.
 */
function tribhuvanCoverHtml(details: Details, images: PreviewImages) {
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  const logoHtml = logo
    ? `<img class="pd-logo" src="${escapeHtml(logo.url)}" height="101" width="${Math.round((101 * logo.width) / Math.max(logo.height, 1))}" alt="">`
    : logoPlaceholder(details, 101);
  const title = plainText(details.title).trim();
  const address = details.collegeAddress.trim();
  const groups = [
    coverLine(universityOf(details).name.toUpperCase(), "University", "pd-big") +
      coverLine(details.faculty, "Faculty", "pd-medium"),
    logoHtml,
    (title ? `<p class="pd-big">${escapeHtml(title.toUpperCase())}</p>` : placeholder("Project title", "pd-big")) +
      coverLine(details.documentLabel, "Line under the title", "pd-bold pd-gap"),
    `<p class="">Submitted to</p>${coverLine(details.department, "Department", "pd-bold")}${coverLine(details.college, "College", "pd-bold")}${address ? `<p class="">${escapeHtml(address)}</p>` : ""}`,
    coverLine(details.fulfillment, "Fulfilment line", "pd-italic") + coverLine(details.degree, "Degree", "pd-bold"),
    `<p class="">Submitted by</p>${coverStudents(details, "pd-bold")}`,
    coverLine(details.date, "Date"),
    details.supervisor.trim()
      ? `<p class="">Under the Supervision of</p><p class="pd-bold">${escapeHtml(details.supervisor.trim())}</p>`
      : // No supervisor yet: the whole block is a placeholder, so the printed cover doesn't keep a lone line.
        `<p class="pd-placeholder">Under the Supervision of</p>${placeholder("Supervisor", "pd-bold")}`,
  ];
  return `<section class="pd-cover pd-report-cover">${groups
    .filter(Boolean)
    .map((group) => `<div>${group}</div>`)
    .join("")}</section>`;
}

/** A detail inside a cover line: the text, or its placeholder while it's empty. */
function inlineValue(text: string, label: string) {
  const trimmed = text.trim();
  return trimmed ? escapeHtml(trimmed) : `<span class="pd-placeholder">[${escapeHtml(label)}]</span>`;
}

/**
 * Pokhara University's internship report cover, as the 2082 sample lays it out: the role and the organization in the
 * title, the college's logo, whom it's submitted to and by (the student with their registration and symbol
 * numbers), the degree, then the place and the month.
 */
function internshipCoverHtml(details: Details, images: PreviewImages) {
  const logoId = coverLogoId(details);
  const logo = logoId ? images.get(logoId) : undefined;
  // About 1.4 in tall, as the sample's college logo.
  const logoHtml = logo
    ? `<img class="pd-logo" src="${escapeHtml(logo.url)}" height="134" width="${Math.round((134 * logo.width) / Math.max(logo.height, 1))}" alt="">`
    : logoPlaceholder(details, 134);
  const [student] = studentsInOrder(details.students).filter(
    (item) => item.name.trim() || item.regNo.trim() || item.rollNo.trim(),
  );
  const title = `<p class="pd-big">AN INTERNSHIP REPORT AS "${inlineValue(details.role.toUpperCase(), "Role")}" AT ${inlineValue(details.organization.toUpperCase(), "Organization")}</p>`;
  const groups = [
    title,
    logoHtml,
    `<p class="pd-medium">Submitted to:</p>${coverLine(universityOf(details).name, "University", "pd-medium")}${coverLine(details.faculty, "Faculty", "pd-medium")}${coverLine(details.college, "College", "pd-medium")}`,
    `<p class="pd-medium">Submitted by:</p>${coverLine(student?.name ?? "", "Student name", "pd-medium")}<p>Reg. No. : ${inlineValue(student?.regNo ?? "", "PU Reg. No.")}</p><p>Symbol No: ${inlineValue(student?.rollNo ?? "", "Symbol No.")}</p>`,
    coverLine(details.documentLabel, "AN INTERNSHIP REPORT", "pd-bold") +
      coverLine(details.fulfillment, "Fulfilment line") +
      coverLine(details.degree, "Degree", "pd-bold"),
    coverLine(details.place, "Place") + coverLine(details.date, "Date"),
  ];
  return `<section class="pd-cover pd-report-cover">${groups.map((group) => `<div>${group}</div>`).join("")}</section>`;
}

/** The list of abbreviations as two columns without borders, the short forms on the left (as the internship sample's). */
function abbreviationColumnsHtml(text: string) {
  const items = parseAbbreviations(text);
  if (items.length === 0) return placeholder("Abbreviations: list them in the Abbreviations box");
  return `<table class="pd-abbr-columns"><tbody>${items
    .map((item) => `<tr><td>${escapeHtml(item.short)}</td><td>${escapeHtml(item.full)}</td></tr>`)
    .join("")}</tbody></table>`;
}

/** An unnumbered recommendation page of the internship report: its title, its text, then the signature. */
function recommendationPageHtml(id: FrontPage, title: string, text: FixedRun[], signature: Signature) {
  return `<section class="pd-unnumbered" id="f-${id}"><p class="pd-front-title pd-center">${escapeHtml(title)}</p><p class="pd-wide">${runsHtml(text)}</p>${signatureHtml(signature, "pd-sign pd-sign-wide pd-sign-far")}</section>`;
}

/** A Tribhuvan University letter: under the university's, faculty's and college's names, its title, then its text. */
function letterHtml(details: Details, id: string, title: string, text: FixedRun[], signatures: string) {
  const heading = letterHeading(details)
    .map((run) => `<p class="">${runsHtml([run])}</p>`)
    .join("");
  return `<section class="pd-front pd-letter" id="f-${id}"><div class="pd-letter-head">${heading}</div><p class="pd-front-title pd-center">${escapeHtml(title)}</p><p class="pd-wide">${runsHtml(text)}</p>${signatures}</section>`;
}

function signatureHtml(lines: Signature, className = "pd-sign") {
  return `<div class="${className}">${lines.map((run) => `<p class="pd-sign-line">${runsHtml([run])}</p>`).join("")}</div>`;
}

function frontPage(id: string, title: string, body: string, page: "front" | "approval" = "front") {
  return `<section class="pd-${page}" id="f-${id}"><p class="pd-front-title pd-center">${escapeHtml(title)}</p>${body}</section>`;
}

type CaptionList = { id: string; title: string; entries: { id: string; text: string }[] };

/** A list of figures or tables, with the page each one is on; `next`, a second list on the same page (listsTogether). */
function captionListHtml(list: CaptionList, next?: CaptionList) {
  const entries = (items: CaptionList["entries"]) =>
    items.map((entry) => tocEntry(`b-${entry.id}`, entry.text, "pd-toc-entry")).join("");
  return `<section class="pd-front pd-toc" id="f-${list.id}"><p class="pd-front-title pd-center">${escapeHtml(list.title)}</p>${entries(list.entries)}${
    next
      ? `<p class="pd-front-title pd-center pd-list-next" id="f-${next.id}">${escapeHtml(next.title)}</p>${entries(next.entries)}`
      : ""
  }</section>`;
}

export function reportHtml(doc: ProjectDoc, images: PreviewImages) {
  const { details, kind } = doc;
  const layout = layoutOf(details, kind);
  const title = (page: FrontPage) => frontTitleOf(layout, page);
  const { sections, captions } = numberDoc(doc);
  const lists = listStylesOf(doc);
  const figures = captionList(sections, captions, "figure", kind);
  const tables = captionList(sections, captions, "table", kind);
  const pages = reportFrontPages(doc, { figures: figures.length > 0, tables: tables.length > 0 });
  const tribhuvan = layout.pages === "tribhuvan";
  // The lists of figures and tables on one page, where the format has them so and both are printed.
  const together = Boolean(layout.listsTogether) && pages.includes("figures") && pages.includes("tables");
  const figureList = { id: "figures", title: title("figures"), entries: figures };
  const tableList = { id: "tables", title: title("tables"), entries: tables };
  const letterhead = details.letterheadId ? images.get(details.letterheadId) : undefined;
  // The letterhead spans the approval page from 1" to 1" (6.27 in on A4).
  const letterheadWidth = Math.round(6.27 * 96);

  const html: Record<(typeof pages)[number], () => string> = {
    mentorRecommendation: () =>
      recommendationPageHtml(
        "mentorRecommendation",
        title("mentorRecommendation"),
        mentorRecommendationRuns(details),
        mentorSignature(details),
      ),
    supervisorRecommendation: () =>
      recommendationPageHtml(
        "supervisorRecommendation",
        title("supervisorRecommendation"),
        supervisorRecommendationRuns(details),
        internshipSupervisorSignature(details),
      ),
    declaration: () =>
      frontPage(
        "declaration",
        title("declaration"),
        `<p>${runsHtml(declarationRuns(details))}</p>${declarationSignatures(details)
          .map((lines) => signatureHtml(lines))
          .join("")}`,
      ),
    acceptance: () =>
      frontPage(
        "acceptance",
        title("acceptance"),
        acceptanceRuns(details)
          .map((runs) => `<p>${runsHtml(runs)}</p>`)
          .join("") + signatureHtml(supervisorSignature(details, false), "pd-sign pd-sign-wide pd-sign-far"),
      ),
    recommendation: () =>
      letterHtml(
        details,
        "recommendation",
        title("recommendation"),
        recommendationRuns(details),
        signatureHtml(recommendingSignature(details), "pd-sign pd-sign-wide pd-sign-far"),
      ),
    approval: () =>
      tribhuvan
        ? letterHtml(
            details,
            "approval",
            frontTitles.approval,
            evaluatedRuns(details),
            `<div class="pd-sign-grid">${approvingSignatures(details)
              .map((lines) => signatureHtml(lines, "pd-sign pd-sign-wide"))
              .join("")}</div>`,
          )
        : `<section class="pd-approval" id="f-approval">${
            letterhead
              ? `<img class="pd-letterhead" src="${escapeHtml(letterhead.url)}" width="${letterheadWidth}" height="${Math.round((letterheadWidth * letterhead.height) / Math.max(letterhead.width, 1))}" alt="">`
              : ""
          }<p class="pd-ref-no">Ref. No ……………………</p><p class="pd-front-title pd-center">${frontTitles.approval}</p><p class="pd-wide">${runsHtml(approvalRuns(details))}</p><div class="pd-sign-row">${signatureHtml(supervisorSignature(details, true), "pd-sign pd-sign-wide")}${signatureHtml(hodSignature(details), "pd-sign pd-sign-wide")}</div>${signatureHtml([{ text: "External Examiner", bold: false, italic: false }], "pd-sign pd-sign-wide pd-sign-center")}</section>`,
    acknowledgement: () =>
      frontPage(
        "acknowledgement",
        title("acknowledgement"),
        (paragraphsHtml(parseText(doc.acknowledgement), lists.document) ||
          placeholder("Acknowledgement: write it in the Acknowledgement box")) +
          // The internship sample signs it: the student's name and symbol number.
          (kind === "internship" ? signatureHtml(acknowledgementSignature(details), "pd-sign pd-sign-wide") : ""),
      ),
    abstract: () =>
      frontPage(
        "abstract",
        title("abstract"),
        paragraphsHtml(parseText(doc.abstract), lists.document) ||
          placeholder("Abstract: write it in the Abstract box"),
      ),
    abbreviations: () =>
      frontPage(
        "abbreviations",
        title("abbreviations"),
        layout.abbreviationColumns
          ? abbreviationColumnsHtml(doc.abbreviations)
          : `<ul class="pd-abbr">${parseAbbreviations(doc.abbreviations)
              .map(
                (item) =>
                  `<li data-marker="•"><strong>${escapeHtml(item.short)}</strong>\u2002 ${escapeHtml(item.full)}</li>`,
              )
              .join("")}</ul>`,
      ),
    figures: () => captionListHtml(figureList, together ? tableList : undefined),
    tables: () => (together ? "" : captionListHtml(tableList)),
    contents: () =>
      tocHtml(
        sections,
        kind,
        details.university,
        pages
          .filter((page) => page !== "contents" && !unnumberedFrontPages.includes(page))
          .map((page) => ({ id: `f-${page}`, title: title(page) })),
      ),
  };

  const cover =
    layout.pages === "internship"
      ? internshipCoverHtml(details, images)
      : tribhuvan
        ? tribhuvanCoverHtml(details, images)
        : reportCoverHtml(details, images);
  return `<div class="pd-doc pd-report">
    ${cover}
    ${pages.map((page) => html[page]()).join("")}
    <section class="pd-body">${sections.map((section) => sectionHtml(section, captions, images, kind, lists, doc.details)).join("")}</section>
  </div>`;
}

/** The document's pages as HTML, in the layout its kind calls for. */
export function documentHtml(doc: ProjectDoc, images: PreviewImages) {
  return reportLike(doc.kind) ? reportHtml(doc, images) : proposalHtml(doc, images);
}

const serif = `"Times New Roman", var(--font-tinos, Tinos), Times, serif`;

/**
 * The other half of the page counters (see proposalCss), added to the page
 * as a plain style: pagedjs drops counter-increment rules from the CSS it
 * handles, so this one must not go through it. Body pages count 1, 2, …;
 * the report's front pages (the approval page among them) i, ii, …
 */
export const pageCounterCss = `.pagedjs_body_page > .pagedjs_sheet { counter-increment: pd-body-page; }
.pagedjs_front_page > .pagedjs_sheet, .pagedjs_approval_page > .pagedjs_sheet { counter-increment: pd-front-page; }`;

const footerCss = `font-family: ${serif}; font-size: 12pt; line-height: 1.725; vertical-align: bottom; padding-bottom: 45.6pt;`;

/** Word's "1.5 lines" for Times New Roman 12pt is 20.7pt from line to line. */
/**
 * Tribhuvan University's cover and letters: the cover's sub-heading size, and
 * each letter's heading of names and its signatures two to a row.
 */
const tribhuvanCss = `
.pd-doc .pd-medium { font-size: 14pt; font-weight: 700; }
.pd-doc .pd-gap { margin-top: 6pt; }
.pd-doc .pd-letter-head { text-align: center; font-weight: 700; margin: 0 0 24pt; }
.pd-doc .pd-letter-head p { margin: 0; }
.pd-doc .pd-sign-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 0.4in; }
.pd-doc .pd-sign-grid .pd-sign { margin-top: 60pt; break-inside: avoid; }
`;

/** The margin box the page number goes in: bottom centre, or bottom right where the format has it there. */
const numberBox = (layout: Layout) => (layout.pageNumberSide === "right" ? "@bottom-right" : "@bottom-center");

export const proposalCss = (layout: Layout) => `
@page { size: A4; margin: 1in 1in 1in ${layout.leftMargin}in; }
/* Body pages count on their own counter, so the cover and front matter stay unnumbered and the body starts at 1.
   (pagedjs ignores counter rules in @page, and a counter-reset on the body's first page doesn't reach the pages
   after it in Chrome.) pagedjs merges this reset into its own; the increment is bodyPageCounterCss. */
.pagedjs_pages { counter-reset: pd-body-page pd-front-page; }
@page body {
  /* Where the approved documents have it: the number's top 62pt above the page's bottom. */
  ${numberBox(layout)} { content: counter(pd-body-page); ${footerCss} }
}
.pd-doc { font-family: ${serif}; font-size: 12pt; line-height: 1.725; color: #000; text-align: left; hyphens: manual; }
/* Justify only paragraphs: pagedjs justifies the last line of any element it splits across pages when that
   element is justified, and the root is split on every page. */
.pd-doc p:not([class]), .pd-doc .pd-ref, .pd-doc .pd-li, .pd-doc .pd-wide { text-align: justify; }
.pd-doc p, .pd-doc figure, .pd-doc table { margin: 0 0 8pt; }
.pd-doc strong { font-weight: 700; }
.pd-doc em { font-style: italic; }

/* A little under the page's 9.69in text height, so the cover never spills onto a second page. */
.pd-doc .pd-cover { page: cover; break-after: page; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 9.2in; }
.pd-doc .pd-cover p { margin: 0; }
.pd-doc .pd-big { font-size: 16pt; font-weight: 700; }
.pd-doc .pd-bold { font-weight: 700; }
.pd-doc .pd-italic { font-style: italic; }
.pd-doc .pd-logo { display: inline-block; }
/* Preview only: the print rules in paged-preview.tsx hide these. */
.pd-doc .pd-placeholder { color: #8a8a8a; }
.pd-doc .pd-logo-placeholder { font-size: 10pt; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; border: 1px dashed #8a8a8a; align-self: center; }

.pd-doc .pd-front { page: front; break-after: page; }
.pd-doc .pd-front-title { font-size: 16pt; font-weight: 700; text-align: left; margin: 0 0 10pt; }
.pd-doc .pd-center { text-align: center; }
.pd-doc .pd-toc a { display: flex; align-items: baseline; color: inherit; text-decoration: none; text-align: left; }
.pd-doc .pd-toc a::after { content: attr(data-page); }
/* Word's dot leaders: periods on the baseline, from the text up to the page number. */
.pd-doc .pd-toc .pd-dots { flex: 1; overflow: hidden; white-space: nowrap; padding-left: 2pt; }
.pd-doc .pd-toc .pd-dots::before { content: "${".".repeat(300)}"; }
.pd-doc .pd-toc-1 { font-weight: 700; }
.pd-doc .pd-toc-2 { padding-left: 12pt; }
.pd-doc .pd-toc-3 { padding-left: 24pt; }

.pd-doc .pd-body { page: body; }
.pd-doc .pd-new-page { break-before: page; margin-top: 0; }
.pd-doc h2, .pd-doc h3, .pd-doc h4 { font-weight: 700; text-align: left; break-after: avoid; line-height: 1.3; }
.pd-doc h2 { font-size: 16pt; margin: 12pt 0 6pt; }
.pd-doc h3 { font-size: 14pt; margin: 10pt 0 5pt; }
.pd-doc h4 { font-size: 12pt; margin: 8pt 0 4pt; }

/* Text at 0.5in with the marker hanging 0.25in before it; a sub-list moves in another 0.3in. */
.pd-doc ul, .pd-doc ol { list-style: none; margin: 0; padding: 0 0 0 0.5in; }
.pd-doc li ul, .pd-doc li ol { padding-left: 0.3in; }
.pd-doc li { position: relative; margin-bottom: 8pt; }
.pd-doc li > p { margin: 0; }
.pd-doc li > p + p, .pd-doc li > p + ul, .pd-doc li > p + ol, .pd-doc li > ul, .pd-doc li > ol { margin-top: 6pt; }
.pd-doc ul > li::before { content: attr(data-marker); position: absolute; left: -0.25in; }
.pd-doc ol > li::before { content: attr(data-marker); position: absolute; left: -0.3in; width: 0.27in; text-align: left; }

.pd-doc .pd-figure { text-align: center; break-inside: avoid; margin: 6pt 0 12pt; }
.pd-doc .pd-keep { break-inside: avoid; }
.pd-doc .pd-figure img, .pd-doc .pd-diagram-figure svg { display: block; margin: 0 auto 4pt; }
/* A drawn diagram (lib/project-docs/use-case.ts) writes in the text's font. */
.pd-doc .pd-diagram-figure text { font-family: ${serif}; }
.pd-doc figcaption, .pd-doc .pd-caption { font-weight: 700; text-align: center; line-height: 1.3; }
.pd-doc .pd-table-caption { margin: 6pt 0 6pt; break-after: avoid; }
.pd-doc .pd-missing { color: #808080; font-style: italic; text-align: center; border: 1px dashed #aaa; padding: 24pt 0; }

.pd-doc table { width: 100%; border-collapse: collapse; line-height: 1.15; text-align: left; margin-bottom: 12pt; }
.pd-doc th, .pd-doc td { border: 0.5pt solid #000; padding: 3pt 5pt; vertical-align: top; height: calc(20em / 12); }
.pd-doc th { font-weight: 700; }
.pd-doc tr { break-inside: avoid; }

.pd-doc .pd-ref { margin-bottom: 6pt; }

/* A Gantt chart: a fixed column for the task names, the weeks sharing the rest; bars print in grey. */
.pd-doc .pd-gantt { table-layout: fixed; font-size: 10pt; margin: 0 0 4pt; }
.pd-doc .pd-gantt col.pd-gantt-names { width: 34%; }
.pd-doc .pd-gantt th, .pd-doc .pd-gantt td { height: auto; padding: 2pt 0; text-align: center; vertical-align: middle; }
.pd-doc .pd-gantt .pd-gantt-name { text-align: left; padding: 2pt 4pt; overflow-wrap: anywhere; }
.pd-doc .pd-gantt .pd-gantt-task .pd-gantt-name { font-weight: 700; }
.pd-doc .pd-gantt .pd-gantt-step .pd-gantt-name { padding-left: 14pt; }
/* The bar's colour is on each cell (lib/project-docs/gantt.ts). */
.pd-doc .pd-gantt .pd-bar { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${layout.pages === "tribhuvan" ? tribhuvanCss : ""}`;

/**
 * The report on top of the proposal's rules: front pages numbered i, ii, …
 * (the Letter of Approval's letterhead and text reaching out to 1" on the left),
 * chapters on new pages with centred titles, captions without a colon
 * (italic or bold, as the format has them), and the signature blocks.
 */
export const reportCss = (layout: Layout) => {
  // From the margin out to 1" from the page's edge.
  const out = `-${layout.leftMargin - 1}in`;
  return `${proposalCss(layout)}
@page front { ${numberBox(layout)} { content: counter(pd-front-page, lower-roman); ${footerCss} } }
@page approval { ${numberBox(layout)} { content: counter(pd-front-page, lower-roman); ${footerCss} } }

.pd-doc .pd-report-cover { height: 9.3in; }
.pd-doc .pd-medium { font-size: 14pt; font-weight: 700; }
.pd-doc .pd-gap { margin-top: 6pt; }
/* Measured on the approved report: the title's top at the margin, the first line of text 35pt below it. */
.pd-doc.pd-report .pd-front-title { text-align: center; line-height: 1.3; margin-bottom: 11.5pt; }
.pd-doc .pd-approval { page: approval; break-after: page; }
/* The approval page keeps the others' margins (its title and number centred like theirs); its letterhead, text and
   signatures reach out to 1" on the left, as the approved report's do. */
.pd-doc .pd-letterhead { display: block; margin: 0 0 24pt ${out}; }
.pd-doc .pd-ref-no { margin: 0 0 18pt ${out}; font-size: 11pt; }
.pd-doc .pd-approval .pd-wide, .pd-doc .pd-approval .pd-sign-row { margin-left: ${out}; }

.pd-doc .pd-sign { margin-top: 54pt; text-align: left; }
.pd-doc .pd-sign::before { content: ""; display: block; width: 1.05in; border-top: 0.75pt solid #000; margin-bottom: 10pt; }
.pd-doc .pd-sign-wide::before { width: 1.8in; }
.pd-doc .pd-sign-far { margin-top: 157pt; }
.pd-doc .pd-sign-line { margin: 0 0 3pt; }
.pd-doc .pd-sign-row { display: grid; grid-template-columns: 1fr 1fr; column-gap: 0.4in; margin-top: 80pt; }
.pd-doc .pd-sign-row .pd-sign { margin-top: 0; }
.pd-doc .pd-sign-center { width: 1.8in; margin: 104pt auto 0; text-align: center; }
.pd-doc .pd-blank { color: #8a8a8a; }

/* The supervisor log: its names above the table, the students' signatures two to a row under it (the second column
   where the approved report's starts). */
.pd-doc .pd-log-name { margin: 0 0 6pt; }
.pd-doc .pd-log-first { margin-top: -6.5pt; }
.pd-doc .pd-log-signs { display: grid; grid-template-columns: 3.53in 1fr; }
.pd-doc .pd-log-signs .pd-sign { margin-top: 40pt; break-inside: avoid; }

.pd-doc .pd-abbr { margin-top: -6pt; }
.pd-doc .pd-abbr li { margin-bottom: 2.3pt; }

/* The approved report's lists of figures and tables are in capitals (its Word style's). */
.pd-doc .pd-toc-entry { font-weight: 400; text-transform: uppercase; }
/* Headings a little further from their text, captions 1.5-spaced, table cells with room under their text,
   and references set in from the margin: as measured on the approved report. */
.pd-doc.pd-report h3 { margin-bottom: 7pt; }
.pd-doc.pd-report h4 { margin-bottom: 6pt; }
.pd-doc.pd-report figcaption, .pd-doc.pd-report .pd-caption { line-height: 1.725; }
.pd-doc.pd-report .pd-table-caption { margin-bottom: 10pt; }
.pd-doc.pd-report table:not(.pd-gantt) { line-height: 1.32; }
.pd-doc.pd-report table:not(.pd-gantt) th, .pd-doc.pd-report table:not(.pd-gantt) td { padding: 3pt 5pt 11pt; }
.pd-doc.pd-report .pd-ref { margin: 0 0 3.8pt 0.24in; }

.pd-doc.pd-report .pd-chapter { break-before: page; text-align: center; margin: 0 0 11.5pt; }
${layout.reportCaptions === "italic" ? ".pd-doc.pd-report figcaption, .pd-doc.pd-report .pd-caption { font-weight: 400; font-style: italic; }\n" : ""}${layout.reportCaptions === "plain" ? ".pd-doc.pd-report figcaption, .pd-doc.pd-report .pd-caption { font-weight: 400; }\n" : ""}${layout.plainHeadings ? ".pd-doc.pd-report h2, .pd-doc.pd-report h3, .pd-doc.pd-report h4, .pd-doc.pd-report .pd-front-title, .pd-doc.pd-report .pd-toc-1 { font-weight: 400; }\n" : ""}${layout.pages === "internship" ? internshipCss : ""}`;
};

/**
 * Pokhara University's internship report: its recommendation pages unnumbered (on the cover's page style, which has
 * no number), its lists of figures and tables as written (not in capitals), and each week of the weekly log.
 */
const internshipCss = `
.pd-doc .pd-unnumbered { page: cover; break-after: page; }
.pd-doc .pd-report-cover .pd-medium { font-weight: 400; }
.pd-doc .pd-toc-entry { text-transform: none; }
.pd-doc .pd-list-next { margin-top: 24pt; }
.pd-doc .pd-week-name { margin: 0 0 4pt; }
.pd-doc .pd-week-label { margin: 10pt 0 4pt; }
.pd-doc.pd-report table.pd-week td { padding: 3pt 5pt; }
.pd-doc .pd-week-bullet { display: inline-block; width: 0.25in; }
.pd-doc.pd-report table.pd-abbr-columns, .pd-doc.pd-report table.pd-abbr-columns td { border: none; }
.pd-doc table.pd-abbr-columns td { padding: 0 0 4pt; vertical-align: top; }
.pd-doc table.pd-abbr-columns td:first-child { width: 2in; }
`;

/** The CSS for a document of `kind` in `university`'s format. */
export function documentCss(kind: DocKind, university: UniversityKey) {
  const layout = layoutOf(university, kind);
  return reportLike(kind) ? reportCss(layout) : proposalCss(layout);
}
