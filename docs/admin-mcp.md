# Admin MCP server

The admin's AI agent (Claude, or any MCP client) works on the site through an [MCP](https://modelcontextprotocol.io)
server: it reads the scanned papers, saves their text, drafts the questions that come up most, fixes wrong details and
grows the catalog from official sources. The admin reviews what it did at `/admin`.

## Where it lives

- The route is `app/api/mcp/route.ts`, at `/api/mcp`. It speaks Streamable HTTP without sessions: only `POST`, each
  request gets its JSON answer (`GET` and `DELETE` answer 405).
- The protocol is in `lib/mcp/protocol.ts` (tools only, no resources or prompts).
- The tools are in `lib/mcp/admin-tools.ts` (papers and questions), `lib/mcp/edit-tools.ts` (fixes, publishing and the
  edit log) and `lib/mcp/catalog-tools.ts` (the catalog). `adminInstructions` in `admin-tools.ts` is the guidance the
  agent is given when it connects.

## Access

The agent sends `Authorization: Bearer <ADMIN_MCP_TOKEN>`. The token is the `ADMIN_MCP_TOKEN` environment variable (at
least 32 characters, `openssl rand -hex 32`).

- Without the variable the route answers 404, as if it didn't exist.
- A wrong or missing token gets 401. Calls are limited to 120 a minute per address, wrong tokens included.
- The token can edit live papers and subjects, so keep it out of chats and files. Changing it cuts off the old one.

## Connecting a client

Any client that supports HTTP MCP servers with a bearer token works: give it the URL `<site>/api/mcp` (locally,
`http://localhost:3010/api/mcp`) and the header `Authorization: Bearer <the token>`. In Claude Code that is
`claude mcp add --transport http hernehoraa-admin <site>/api/mcp --header "Authorization: Bearer <the token>"`. The
server names itself `hernehoraa-admin`.

## Tools

### Papers and questions

| Tool                   | What it does                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `list_subjects`        | Finds subjects by words in their name, code, program, university or class, with their paper and question counts.                 |
| `get_subject`          | One subject: its papers and syllabus (years, exam label, file links, whether text is saved) and its questions.                   |
| `get_paper_text`       | The text already saved for a paper or syllabus, so a scan is read once.                                                          |
| `save_paper_text`      | Saves what the agent read from the scanned pages, as Markdown, replacing earlier text. Students never see it as it is.           |
| `save_draft_questions` | Replaces a subject's draft questions of one kind: `repeated` (asked in 2 or more exams, each listed) or `practice`.              |
| `publish_questions`    | Publishes questions so students see them on the subject's Questions tab, or moves them back to drafts.                           |
| `hide_paper`           | Takes a published paper, syllabus or note back to drafts (a duplicate or a wrong upload). Nothing is deleted.                    |
| `update_paper`         | Fixes a paper's, syllabus's or note's years, title, exam label or description. Live at once, with a reason.                      |
| `update_subject`       | Fixes a subject's name, course code or description. Live at once, with a reason.                                                 |
| `list_catalog_edits`   | The edits made through `update_paper`, `update_subject`, `publish_questions` and `hide_paper`, with each value before and after. |

Questions are drafts until published. `save_draft_questions` only touches drafts and never changes published
questions. The admin reviews the drafts, and the agent calls `publish_questions` only when the admin asks it to.

### Catalog

| Tool                | What it does                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_catalog`      | What the site already has: universities with their programs, school classes with their streams. Check it before adding.                                                                 |
| `create_university` | Adds a university.                                                                                                                                                                      |
| `create_program`    | Adds a program to a university: level, semester or annual, and how many terms.                                                                                                          |
| `add_subjects`      | Adds many subjects at once to a program's terms or a school class. A subject already there is skipped and listed, never changed.                                                        |
| `create_stream`     | Adds a stream (for example Science) to a school class, when the official curriculum names it.                                                                                           |
| `add_paper`         | Stores a past paper or syllabus PDF from an official site on a subject and publishes it. The PDF and the page listing it must be on an official domain (`lib/mcp/official-sources.ts`). |

Catalog tools take a source (the official page or PDF) and are live at once.

## What gets logged

Every change the agent makes to live content is written to the `catalog_edits` table (`lib/db/schema/questions.ts`)
with its reason or source, and shown to the admin at `/admin/edits` ("Agent edits"). `list_catalog_edits` gives the
agent the same log, so it can check a change or put a value back with the same tool.
