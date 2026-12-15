import { type Paragraph, parseInline, parseReferences, parseText, plainText, type Run } from "./markup";
import { type Block, type Details, type ProjectDoc, studentNumbers } from "./model";
import { captionText, flattenSections, headingLabel, type NumberedSection, numberSections } from "./numbering";
import { figureSize } from "./images";

/*
 * The proposal as HTML + CSS for the paged preview (pagedjs splits it into A4
 * pages; the browser's "Save as PDF" prints them). Same rules as the Word
 * file (docx.ts): A4, margins 1" with 1.5" on the left, Times New Roman,
 * titles 16pt, sub-titles 14pt, body 12pt justified at 1.5 lines.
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

function runsHtml(runs: Run[]) {
  return runs
    .map((run) => {
      let html = escapeHtml(run.text);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");
}

function paragraphsHtml(paragraphs: Paragraph[]) {
  return paragraphs
    .map((paragraph) => {
      if (paragraph.kind === "paragraph") return `<p>${runsHtml(paragraph.runs)}</p>`;
      if (paragraph.kind === "bullets") return `<ul>${paragraph.items.map((item) => `<li>${runsHtml(item)}</li>`).join("")}</ul>`;
      return paragraph.items
        .map((item) => `<div class="pd-item"><span>${escapeHtml(item.marker)}</span><span>${runsHtml(item.runs)}</span></div>`)
        .join("");
    })
    .join("");
}

function blockHtml(block: Block, label: string | undefined, images: PreviewImages) {
  switch (block.type) {
    case "text":
      return paragraphsHtml(parseText(block.text));
    case "references":
      return parseReferences(block.text)
        .map((runs, index) => `<p class="pd-ref">[${index + 1}] ${runsHtml(runs)}</p>`)
        .join("");
    case "figure": {
      const caption = `<figcaption>${escapeHtml(captionText(label ?? "Figure", block.caption))}</figcaption>`;
      const image = block.imageId ? images.get(block.imageId) : undefined;
      if (!image) {
        return `<figure class="pd-figure"><p class="pd-missing">[Image for ${escapeHtml(label ?? "this figure")} goes here]</p>${caption}</figure>`;
      }
      const size = figureSize(image, block.width);
      return `<figure class="pd-figure"><img src="${escapeHtml(image.url)}" width="${size.width}" height="${size.height}" alt="">${caption}</figure>`;
    }
    case "table": {
      const columns = Math.max(...block.rows.map((row) => row.length));
      const pad = (row: string[]) => [...row, ...Array.from({ length: columns - row.length }, () => "")];
      const [head, ...body] = block.rows;
      const cells = (row: string[], tag: "th" | "td") =>
        `<tr>${pad(row)
          .map((cell) => `<${tag}>${runsHtml(parseInline(cell.replace(/\s*\n\s*/g, " ")))}</${tag}>`)
          .join("")}</tr>`;
      return (
        `<p class="pd-caption pd-table-caption">${escapeHtml(captionText(label ?? "Table", block.caption))}</p>` +
        `<table><thead>${cells(head, "th")}</thead><tbody>${body.map((row) => cells(row, "td")).join("")}</tbody></table>`
      );
    }
  }
}

function sectionHtml(section: NumberedSection, captions: Map<string, string>, images: PreviewImages): string {
  const tag = `h${section.depth + 1}`;
  return (
    `<${tag} id="s-${escapeHtml(section.id)}">${escapeHtml(headingLabel(section))}</${tag}>` +
    section.blocks.map((block) => blockHtml(block, captions.get(block.id), images)).join("") +
    section.children.map((child) => sectionHtml(child, captions, images)).join("")
  );
}

function coverHtml(details: Details, images: PreviewImages) {
  const line = (text: string, className = "") => (text.trim() ? `<p class="${className}">${escapeHtml(text.trim())}</p>` : "");
  const logo = details.logoId ? images.get(details.logoId) : undefined;
  // About 1.6 in tall, like the approved cover.
  const logoHtml = logo
    ? `<img class="pd-logo" src="${escapeHtml(logo.url)}" height="154" width="${Math.round((154 * logo.width) / Math.max(logo.height, 1))}" alt="">`
    : "";
  const students = details.students
    .filter((student) => student.name.trim() || student.regNo.trim() || student.rollNo.trim())
    .map((student) => line(student.name.toUpperCase()) + line(studentNumbers(student.regNo, student.rollNo)))
    .join("");
  // Groups spread down the page (flex, space-between), like the approved covers.
  const groups = [
    line(details.college, "pd-big") + line(details.collegeAddress, "pd-bold"),
    logoHtml,
    `<p class="pd-bold">Affiliated To:</p>${line(details.university, "pd-big")}${line(details.department)}`,
    line(details.documentLabel) +
      (details.title.trim() ? `<p class="pd-bold">"${escapeHtml(plainText(details.title).trim())}"</p>` : ""),
    `<p class="pd-bold">Submitted To:</p>${line(details.submittedTo)}${line(details.fulfillment, "pd-italic")}${line(details.degree)}`,
    `<p class="pd-bold">Submitted By:</p>${students}`,
    line(details.date, "pd-bold"),
  ];
  return `<section class="pd-cover">${groups
    .filter(Boolean)
    .map((group) => `<div>${group}</div>`)
    .join("")}</section>`;
}

function tocHtml(sections: NumberedSection[]) {
  return `<section class="pd-front pd-toc"><p class="pd-front-title pd-center">Table of Contents</p>
    ${flattenSections(sections)
      .map(
        (section) =>
          `<a class="pd-toc-${section.depth}" href="#s-${escapeHtml(section.id)}"><span>${escapeHtml(headingLabel(section))}</span><span class="pd-dots"></span></a>`,
      )
      .join("")}
  </section>`;
}

/**
 * Writes each contents entry's page number once pagedjs has laid out the
 * pages: the body page (1, 2, …) its heading landed on. The numbers are short
 * and right-aligned, so filling them in doesn't move anything.
 */
export function numberContents(pages: HTMLElement) {
  const bodyPages = [...pages.querySelectorAll(".pagedjs_body_page")];
  for (const link of pages.querySelectorAll<HTMLAnchorElement>(".pd-toc a[href^='#s-']")) {
    const target = pages.querySelector(`[id="${CSS.escape(link.getAttribute("href")!.slice(1))}"]`);
    const index = target ? bodyPages.indexOf(target.closest(".pagedjs_page")!) : -1;
    link.dataset.page = index >= 0 ? String(index + 1) : "";
  }
}

export function proposalHtml(doc: ProjectDoc, images: PreviewImages) {
  const { sections, captions } = numberSections(doc.sections);
  return `<div class="pd-doc">
    ${coverHtml(doc.details, images)}
    <section class="pd-front"><p class="pd-front-title">Abstract</p>${paragraphsHtml(parseText(doc.abstract))}</section>
    ${tocHtml(sections)}
    <section class="pd-body">${sections.map((section) => sectionHtml(section, captions, images)).join("")}</section>
  </div>`;
}

const serif = `"Times New Roman", var(--font-tinos, Tinos), Times, serif`;

/**
 * The other half of the body page counter (see proposalCss), added to the
 * page as a plain style: pagedjs drops counter-increment rules from the CSS
 * it handles, so this one must not go through it.
 */
export const bodyPageCounterCss = `.pagedjs_body_page > .pagedjs_sheet { counter-increment: pd-body-page; }`;

/** Word's "1.5 lines" for Times New Roman 12pt is 20.7pt from line to line. */
export const proposalCss = `
@page { size: A4; margin: 1in 1in 1in 1.5in; }
/* Body pages count on their own counter, so the cover and front matter stay unnumbered and the body starts at 1.
   (pagedjs ignores counter rules in @page, and a counter-reset on the body's first page doesn't reach the pages
   after it in Chrome.) pagedjs merges this reset into its own; the increment is bodyPageCounterCss. */
.pagedjs_pages { counter-reset: pd-body-page; }
@page body {
  /* Where Word puts it with the footer 0.5" from the edge: the number's top about 61pt above the page's bottom. */
  @bottom-center { content: counter(pd-body-page); font-family: ${serif}; font-size: 12pt; line-height: 1.725; vertical-align: bottom; padding-bottom: 40pt; }
}
.pd-doc { font-family: ${serif}; font-size: 12pt; line-height: 1.725; color: #000; text-align: left; hyphens: manual; }
/* Justify only paragraphs: pagedjs justifies the last line of any element it splits across pages when that
   element is justified, and the root is split on every page. */
.pd-doc p:not([class]), .pd-doc .pd-ref, .pd-doc li, .pd-doc .pd-item > span:last-child { text-align: justify; }
.pd-doc p, .pd-doc figure, .pd-doc table { margin: 0 0 8pt; }
.pd-doc ul { margin: 0; }
.pd-doc strong { font-weight: 700; }
.pd-doc em { font-style: italic; }

/* A little under the page's 9.69in text height, so the cover never spills onto a second page. */
.pd-doc .pd-cover { page: cover; break-after: page; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 9.2in; }
.pd-doc .pd-cover p { margin: 0; }
.pd-doc .pd-big { font-size: 16pt; font-weight: 700; }
.pd-doc .pd-bold { font-weight: 700; }
.pd-doc .pd-italic { font-style: italic; }
.pd-doc .pd-logo { display: inline-block; }

.pd-doc .pd-front { page: front; break-after: page; }
.pd-doc .pd-front-title { font-size: 16pt; font-weight: 700; text-align: left; margin: 0 0 10pt; }
.pd-doc .pd-center { text-align: center; }
.pd-doc .pd-toc a { display: flex; align-items: baseline; color: inherit; text-decoration: none; text-align: left; }
.pd-doc .pd-toc a::after { content: attr(data-page); padding-left: 4pt; }
.pd-doc .pd-toc .pd-dots { flex: 1; border-bottom: 1.5px dotted #000; margin-left: 4pt; transform: translateY(-4pt); }
.pd-doc .pd-toc-1 { font-weight: 700; }
.pd-doc .pd-toc-2 { padding-left: 12pt; }
.pd-doc .pd-toc-3 { padding-left: 24pt; }

.pd-doc .pd-body { page: body; }
.pd-doc h2, .pd-doc h3, .pd-doc h4 { font-weight: 700; text-align: left; break-after: avoid; line-height: 1.3; }
.pd-doc h2 { font-size: 16pt; margin: 12pt 0 6pt; }
.pd-doc h3 { font-size: 14pt; margin: 10pt 0 5pt; }
.pd-doc h4 { font-size: 12pt; margin: 8pt 0 4pt; }

.pd-doc ul { list-style: none; padding: 0 0 0 0.5in; }
.pd-doc ul li { position: relative; margin-bottom: 8pt; }
.pd-doc ul li::before { content: "•"; position: absolute; left: -0.25in; }
.pd-doc .pd-item { display: grid; grid-template-columns: 0.25in 1fr; margin: 0 0 8pt 0.25in; }

.pd-doc .pd-figure { text-align: center; break-inside: avoid; margin: 6pt 0 12pt; }
.pd-doc .pd-figure img { display: block; margin: 0 auto 4pt; }
.pd-doc figcaption, .pd-doc .pd-caption { font-weight: 700; text-align: center; line-height: 1.3; }
.pd-doc .pd-table-caption { margin: 6pt 0 6pt; break-after: avoid; }
.pd-doc .pd-missing { color: #808080; font-style: italic; text-align: center; border: 1px dashed #aaa; padding: 24pt 0; }

.pd-doc table { width: 100%; border-collapse: collapse; line-height: 1.15; text-align: left; margin-bottom: 12pt; }
.pd-doc th, .pd-doc td { border: 0.5pt solid #000; padding: 3pt 5pt; vertical-align: top; }
.pd-doc th { font-weight: 700; }
.pd-doc tr { break-inside: avoid; }

.pd-doc .pd-ref { margin-bottom: 6pt; }
`;
