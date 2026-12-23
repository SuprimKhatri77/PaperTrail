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
- School classes 8 to 12, SEE included.

It's free, and nobody needs to sign up to read or download anything.

## What's in it

- **Past papers:** sorted by university, program, semester (or year) and subject, newest exam first. Open one in a
  click, read it in the page or full screen, or download it.
- **Notes:** by unit, beside the papers of the same subject.
- **Every paper in one table:** at `/papers`, filtered by university, program or class, by kind and by year.
- **Search:** a command palette on every page (press `/`) that finds subjects, papers and notes as you type.
- **The proposal & report writer:** write a minor project proposal or the final report in your university's format
  (PU BCA and BCSIT, TU BCA and BSc CSIT). You write the chapters; the cover, the approval letters, the contents,
  numbered headings and captions come out ready to hand in. Draw use case, data flow, ER, class and other UML
  diagrams, Gantt charts and tables in the page, and download a PDF or a Word file. Your draft stays in your
  browser.
- **Defense slides:** made from your report (the problem, objectives, methodology, your diagrams and Gantt chart,
  results and conclusion), edited in the browser and downloaded as PowerPoint or PDF.
- **Works on patchy data:** add it to your phone's home screen, and the pages and papers you opened still open when
  the data runs out.

![A subject's papers and notes](docs/images/subject.png)

![Starting a proposal in the writer](docs/images/writer.png)

## What's coming

- **Most-repeated questions:** each subject's questions pulled out of its papers and grouped, so you see what comes
  every year.
- **Students send in papers:** upload the paper from last week's exam, and it goes live after a review.
- **Internship report format** in the writer.

## Docs

For anyone working on the code:

- [Setup](docs/setup.md): run it locally (Docker, the database, seed data, the dev server) and the scripts.
- [Stack](docs/stack.md): what it's built with, how the code is laid out, caching and tests.
- [Admin](docs/admin.md): admin accounts and sending email in production.
- [Deploying](docs/deploying.md): Vercel, the environment variables, migrations and the cron job.
- [The writer](docs/project-docs.md): how the proposal & report writer is put together.
