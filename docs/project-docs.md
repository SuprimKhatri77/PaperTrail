# The writer

The proposal & report writer (`/tools/project-docs`) lets a student write a minor project proposal or the final
project report in their university's format, then download it as a PDF or a Word file. It runs entirely in the
browser: no account, and the draft never reaches the server.

The page is `app/(workspace)/tools/project-docs`, the UI is in `components/project-docs/` (the editor is
`editor.tsx`, its start screen `start-screen.tsx`), and the logic is in `lib/project-docs/`.

## The document

`model.ts` defines a document with zod: its kind (proposal or report), its format, the cover details (college,
students, supervisor, title), and its sections. Each section holds blocks:

- **text**, in the editor's own light markup (`markup.ts`, `rich.ts`), with lists in the document's list style;
- **figure**: an image, or a diagram;
- **table**;
- **references**;
- **supervisor log**, for the report's meeting log.

Headings, figures and tables are numbered from where they sit (`numbering.ts`), so moving a section renumbers
everything after it.

## Formats and outlines

`universities.ts` holds each format: Pokhara University's BCA and BCSIT, and Tribhuvan University's BCA and BSc CSIT.
A format sets the cover's wording and emblem, the registration-number label, the binding margin, how captions look,
and which front pages the report prints and in what order. The report's fixed pages (declaration, acceptance,
recommendation, approval letters) are worded in `report-pages.ts`.

A new document starts from one of its format's outlines: the university's guidelines, or the outline of an approved
project (`outlines.ts`, `outlines-tu.ts`). Students rename, add and remove sections afterwards.

## Diagrams

- **Use case diagrams** come from a form (actors, use cases, include and extend arrows), laid out by `use-case.ts`.
- **Data flow, ER, class, sequence, activity, state, component and deployment diagrams, and Gantt charts** are drawn
  on an Excalidraw canvas from a starter (`*-canvas.ts`, `gantt.ts`). Drawings print as vector figures in the PDF
  and in Word (`canvas.ts`).
- Figures can be resized as a share of the text width (`images.ts`).

## Output

- **PDF:** `html.ts` renders the document as HTML and CSS, Paged.js splits it into A4 pages in the preview, and the
  browser's "Save as PDF" prints them.
- **Word:** `docx.ts` builds the same pages with the `docx` package, using Word's real heading styles so the table
  of contents field picks them up.

The two follow the same rules: A4, Times New Roman, 12pt body at 1.5 lines, and the format's binding margin.
`checks.ts` lists what's still missing before submitting (the supervisor's name, an empty section, a figure with no
image) as a to-do list next to the download buttons.

## Defense slides

`/tools/project-docs/slides?report=<id>` (`components/project-docs/slides-editor.tsx`; without an id, the last edited report) turns a report into slides for the
project defense, without AI. The writer opens it from its **Slides** button, shown while the report is open; without a
report draft the page sends the student to write one.

- `slides.ts` builds the deck: a title slide from the cover details, then the problem, the objectives and the
  methodology, every drawn diagram (and pictures captioned as diagrams), the Gantt chart, the results, the conclusion
  and future work, and a thank-you slide. Each part is found by its heading, so it works across the formats' outlines;
  a chapter with no writing of its own takes its sub-sections'.
- Text becomes points by simple rules: each list item is a point, a paragraph gives one per sentence (not splitting
  after "e.g." or an initial), the full stop goes, and a point longer than 20 words is cut, after a comma when there
  is one, with "…". Six points to a slide, two slides at most per part.
- The student renames, rewrites, reorders, adds and removes slides. A figure's slide keeps only the figure's id, so it
  always shows the report's current drawing; when the report's words change, the page offers to make the slides again
  (with Undo).
- **PowerPoint:** `slides-pptx.ts` builds the `.pptx` with `pptxgenjs`, loaded only when the student downloads. Text is
  in Arial, which every computer has; diagrams go in as PNGs (`diagram-images.ts`) and the Gantt chart as a real
  table.
- **PDF:** the browser's print, as the report's: a copy of the slides goes under `<body>`, one to a 16:9 page.
- The slides (`slide-view.tsx`) are drawn in container query units, so the list's thumbnails, the large slide and the
  printed page are one picture, from the same positions PowerPoint gets (`slideDesign` in `slides.ts`).

## Drafts

- `storage.ts` keeps the student's proposals and reports (`draft:<id>`), each report's defense slides
  (`slides:<reportId>`), and the images they use, in IndexedDB. The database is still named `papertrail-project-docs`,
  after the site's old name, so drafts saved before the rename still open. Drafts from before there could be several
  (one per kind, under `current` and `report`, with the slides under `slides`) move once to the ids `proposal` and
  `report`.
- With drafts saved, `/tools/project-docs` lists them (`drafts-home.tsx`); `?draft=<id>` opens one, and `?kind=` the
  last edited of that kind. New starts another draft and keeps the open one; Delete has an Undo. Opening a draft file
  always makes a new draft.
- `draft-file.ts` downloads and opens a draft as one `.json` file, images included, to move it to another device.
- When a second tab saves the same draft, the first one stops saving, so the two can't overwrite each other.

## Writing with AI

The writer doesn't call any AI service. `agent.ts` builds a prompt from the draft's outline for the student to paste
into their own chatbot (ChatGPT, Claude, Gemini). The reply comes back with each part under a `@@ <number> <title>`
line, and pasting it fills the matching parts. `agent-diagrams.ts` does the same for diagrams.
