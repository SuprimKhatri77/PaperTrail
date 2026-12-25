# Admin

Admins add universities, programs, subjects, classes, papers and notes at `/admin`.

## Access

Admins sign in at `/admin/sign-in` with email and password (Better Auth). Only emails listed in `ADMIN_EMAILS` can
create an account, and the list is checked on every admin request, so removing an email revokes access straight
away. New accounts confirm their email first; locally every email lands in Mailpit at http://localhost:8026.

## Email in production

Email goes out only for admin sign-up confirmation and password resets. `EMAIL_PROVIDER` chooses how; switching later
is a one-line change.

- **Gmail over SMTP** (`EMAIL_PROVIDER=smtp`, no domain needed):
  1. Turn on 2-Step Verification for the Google account.
  2. Create an app password at https://myaccount.google.com/apppasswords and copy the 16 characters (without the
     spaces).
  3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<the Gmail address>`,
     `SMTP_PASSWORD=<the app password>` and `EMAIL_FROM="Hernehoraa <the Gmail address>"`. Gmail rewrites any other
     sender to the account's address.
- **Resend** (`EMAIL_PROVIDER=resend`): set `RESEND_API_KEY` and an `EMAIL_FROM` on a domain verified in Resend.

Set `NEXT_PUBLIC_SITE_URL` to the deployed URL so links in emails point there (see [Deploying](deploying.md)).

## Papers students send in

Any subject or paper page has a "Have a paper or notes we're missing?" link. Students send a PDF or photos of the
pages, say whether it's a question paper or notes and its year, and can leave a name and email; no account needed.
What they send waits under **Submissions** in the admin and is never on the site until approved:

- **Approve** opens the details to fix (subject, type, year, exam, title, description) and publishes it as a normal
  paper or note with the student's files.
- **Reject** deletes it and its files from storage.

The sender's name and email show only in the admin and are not kept after approving or rejecting. Uploads have the
same type and size limits as the admin's, and each visitor (by IP) can send 8 an hour and upload up to 200 MB an hour.
Students' files waiting for review stay under 500 MB in all (`lib/submissions/student-storage.ts`); past that,
students are asked to try later while admins upload as usual. Cloudflare Turnstile (`lib/turnstile.ts`) checks the
upload when its keys are set, and a hidden field catches bots. Files a student uploaded but never sent are removed by
the daily cleanup.

## Papers students ask for

Under a subject's question papers, the years it's missing get a "Request it" button: the gaps between its first
paper and last year (looking back at most ten years), or the last three years when it has no papers yet. One click,
no account; each visitor counts once per subject and year. **Requests** in the admin lists them most wanted first,
each with a link to upload that year's paper. A request disappears once a published paper covers its year.

## The admin's agent

An AI agent can read the scanned papers, draft each subject's most repeated questions and add to the catalog through an
MCP server; the admin reviews its drafts and its edits at `/admin`. See [Admin MCP server](admin-mcp.md).
