import type { ReactElement } from "react";

import type { RequestDetails } from "./request-details";
import { AccountEmail } from "./templates/account-email";

/**
 * The account emails Hernehoraa sends, subject and body. Kept apart from the
 * auth config so the copy can be read (and tested) in one place.
 */
type Recipient = { name: string; email: string };
type Message = { subject: string; react: ReactElement };

const adminReason =
  "You're getting this because this address belongs to a Hernehoraa admin account. Students browse without an account, so they never get these emails.";

function detailRows(user: Recipient, request: RequestDetails): [string, string | null][] {
  return [
    ["account", user.email],
    ["when", request.when],
    ["device", request.device],
    ["location", request.place ? `${request.place} (approximate)` : null],
  ];
}

export function verifyEmailMessage({
  user,
  url,
  expiresIn,
  request,
  siteUrl,
}: {
  user: Recipient;
  url: string;
  expiresIn: string;
  request: RequestDetails;
  siteUrl: string;
}): Message {
  return {
    subject: "Confirm your email for Hernehoraa admin",
    react: (
      <AccountEmail
        preview={`One click to finish setting up your admin account. The link works for ${expiresIn}.`}
        eyebrow="email confirmation"
        heading={{ lead: "Confirm", marked: "your email." }}
        greetingName={user.name}
        intro={[
          <>
            Confirm that <b>{user.email}</b> is your address to finish setting up your Hernehoraa admin account.{" "}
            {"Until you do, you can't sign in."}
          </>,
        ]}
        action={{ label: "Confirm email address", url, expiresIn }}
        steps={[
          "The button opens Hernehoraa and signs you in. There's nothing else to fill in.",
          "You land on the admin overview: add universities, programs, subjects and school classes there.",
          "Upload question papers, notes and syllabi, and publish them when they're ready for students.",
        ]}
        details={detailRows(user, request)}
        notYou={{
          title: "Didn't create an account?",
          body: `You can ignore this email. Nobody can sign in to the account until the address is confirmed, and the link stops working after ${expiresIn}.`,
        }}
        siteUrl={siteUrl}
        reason={adminReason}
      />
    ),
  };
}

export function resetPasswordMessage({
  user,
  url,
  expiresIn,
  minPasswordLength,
  request,
  siteUrl,
}: {
  user: Recipient;
  url: string;
  expiresIn: string;
  minPasswordLength: number;
  request: RequestDetails;
  siteUrl: string;
}): Message {
  return {
    subject: "Reset your Hernehoraa password",
    react: (
      <AccountEmail
        preview={`Choose a new password for your admin account. The link works for ${expiresIn}.`}
        eyebrow="password reset"
        heading={{ lead: "Choose a", marked: "new password." }}
        greetingName={user.name}
        intro={[
          <>
            We got a request to reset the password for the Hernehoraa admin account <b>{user.email}</b>. Use the button
            below to choose a new one.
          </>,
        ]}
        action={{ label: "Choose a new password", url, expiresIn }}
        steps={[
          `Pick a new password of at least ${minPasswordLength} characters, one you don't use anywhere else.`,
          "For safety, every device signed in to this account is signed out once it's saved.",
          "Sign in again with the new password. We'll email you to confirm the change.",
        ]}
        details={detailRows(user, request)}
        notYou={{
          title: "Didn't ask for this?",
          body: "Ignore this email and your password stays the same: nothing changes unless the button is used. If these keep arriving, someone may be trying your address, so keep your password unique to Hernehoraa.",
        }}
        siteUrl={siteUrl}
        reason={adminReason}
      />
    ),
  };
}

export function passwordChangedMessage({
  user,
  how,
  request,
  siteUrl,
}: {
  user: Recipient;
  /** "reset" from the emailed link, or "changed" on the account page. */
  how: "reset" | "changed";
  request: RequestDetails;
  siteUrl: string;
}): Message {
  const site = siteUrl.replace(/\/$/, "");
  const via =
    how === "reset"
      ? "was just reset with a link from a password reset email"
      : "was just changed from the account page";
  const signedOut =
    how === "reset"
      ? "Every device that was signed in has been signed out."
      : "Every other device that was signed in has been signed out.";
  return {
    subject: "Your Hernehoraa password was changed",
    react: (
      <AccountEmail
        preview={`The password for ${user.email} was just changed. If that was you, there's nothing to do.`}
        eyebrow="security notice"
        heading={{ lead: "Your password", marked: "was changed." }}
        greetingName={user.name}
        intro={[
          <>
            The password for the Hernehoraa admin account <b>{user.email}</b> {via}. {signedOut}
          </>,
          "If this was you, there's nothing else to do.",
        ]}
        action={{ label: "Sign in to the admin panel", url: `${site}/admin/sign-in` }}
        details={detailRows(user, request)}
        notYou={{
          title: "Wasn't you?",
          body: (
            <>
              Someone may know your password or have access to your email.{" "}
              <a href={`${site}/admin/forgot-password`} style={{ color: "#18181b", textDecoration: "underline" }}>
                Reset your password now
              </a>
              , change your email password too, and let the other admins know.
            </>
          ),
        }}
        siteUrl={siteUrl}
        reason={adminReason}
      />
    ),
  };
}

export function twoFactorCodeMessage({
  user,
  code,
  expiresIn,
  request,
  siteUrl,
}: {
  user: Recipient;
  code: string;
  expiresIn: string;
  request: RequestDetails;
  siteUrl: string;
}): Message {
  return {
    // The code leads the subject: it shows in the notification, and mail apps offer it to fill in.
    subject: `${code} is your Hernehoraa sign-in code`,
    react: (
      <AccountEmail
        preview={`Your sign-in code is ${code}. It works for ${expiresIn}.`}
        eyebrow="sign-in code"
        heading={{ lead: "Your", marked: "sign-in code." }}
        greetingName={user.name}
        intro={[
          <>
            Someone signed in to the Hernehoraa admin account <b>{user.email}</b> with its password. Type or paste this
            code on the sign-in page to finish.
          </>,
        ]}
        code={{ value: code, expiresIn }}
        details={detailRows(user, request)}
        notYou={{
          title: "Didn't just sign in?",
          body: "Someone has your password. Don't share this code with anyone: without it they can't get in. Then change your password from the admin's account page, or with Forgot password on the sign-in page.",
        }}
        siteUrl={siteUrl}
        reason={adminReason}
      />
    ),
  };
}
