<p align="center">
  <img src="app/icon.svg" alt="The Hernehoraa logo: two eyes peeking over a question paper" width="96" />
</p>

<h1 align="center">Hernehoraa</h1>

<p align="center"><strong>Exam aayo? Aba ta herne hola ne.</strong></p>

Every past question paper and note for your university course or school class, in one place and sorted, so the night
before the exam goes into studying instead of scrolling a 300-message group chat for a blurry photo.

The name is the question every student asks a senior a week before the exam: _herne hora?_ ("shall we have a
look?"). Here you can, without asking anyone.

![The home page](docs/images/home.png)

## Who it's for

Students in Nepal:

- Tribhuvan, Pokhara, Kathmandu and Purbanchal universities: BCA, BSc CSIT, BBS, BBA, BE and more, semester by
  semester.
- School classes 8 to 12, SEE included, with the streams of classes 11 and 12.

It's free, and nobody needs to sign up to read or download anything.

## What's in it

- **Past papers:** sorted by university, program, semester (or year) and subject, newest exam first. Open one in a
  click, read it in the page or full screen, or download it. On phones the pages are drawn in the page itself, so a
  scan doesn't open in a clumsy embedded viewer.
- **Notes:** by unit, beside the papers of the same subject.
- **Questions:** a tab on a subject with its most repeated questions, pulled out of its papers and grouped, and
  practice questions for the topics the papers cover little. It shows once they've been reviewed and published.
- **Papers you're missing:** send in a paper or notes from last week's exam (no account, checked by Cloudflare
  Turnstile, with a cap on how much one visitor can send) and it goes live after an admin reviews it. Where a subject
  has no paper for a year, ask for it with one click.
- **Every paper in one table:** at `/papers`, filtered by university, program or class, by kind and by year.
- **Finding your way:** a bar over the catalog pages by default; prefer a sidebar tree? Switch to it and the site
  remembers. A command palette on every page (press `/`) finds subjects, papers and notes as you type.
- **The proposal, report and internship report writer:** write a minor project proposal, the final report or the
  internship report (Pokhara University's BCA) in your university's format (Pokhara University BCA and BCSIT,
  Tribhuvan University BCA and BSc CSIT). You write the chapters; the cover, the approval letters, the contents,
  numbered headings and captions come out ready to hand in. Draw use case, data flow, ER, class and other UML
  diagrams, Gantt charts and tables in the page, and download a PDF or a Word file. Keep several drafts, listed on the
  writer's home; they stay in your browser. Writing is free; downloading your document takes a one-time code (see
  `/pricing`): Manual, or AI prompt, which builds a prompt for your own AI to draft the chapters with you. A built-in
  AI is coming.
- **Slides:** a standalone tool at `/tools/slides` for presentations of your own, with layouts, styles and pictures,
  edited in the browser and downloaded as PowerPoint or PDF. Defense slides can also be made from your report (the
  problem, objectives, methodology, your diagrams and Gantt chart, results and conclusion).
- **Works on patchy data:** add it to your phone's home screen, and the pages and papers you opened still open when
  the data runs out.

![A subject's papers and notes](docs/images/subject.png)

![Starting a proposal in the writer](docs/images/writer.png)

## Docs

For anyone working on the code:

- [Setup](docs/setup.md): run it locally (Docker, the database, seed data, the dev server) and the scripts.
- [Stack](docs/stack.md): what it's built with, how the code is laid out, caching and tests.
- [Admin](docs/admin.md): admin accounts, sending email in production, and the papers students send in or ask for.
- [Admin MCP server](docs/admin-mcp.md): how the admin's AI agent reads papers, drafts questions and grows the catalog.
- [Deploying](docs/deploying.md): Vercel, the environment variables, migrations and the cron job.
- [The writer](docs/project-docs.md): how the proposal & report writer is put together.
