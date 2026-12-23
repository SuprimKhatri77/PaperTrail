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
