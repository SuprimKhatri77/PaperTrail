import "server-only";

import { render } from "@react-email/components";
import nodemailer, { type Transporter } from "nodemailer";
import type { ReactElement } from "react";
import { Resend } from "resend";

import { env } from "@/lib/env";

type Message = { to: string; subject: string; react: ReactElement };
type Rendered = { to: string; subject: string; html: string; text: string };

let smtp: Transporter | undefined;
let resend: Resend | undefined;

/** SMTP: Mailpit locally, or a real server (Gmail with an app password) in production. */
async function sendWithSmtp(message: Rendered) {
  if (env.NODE_ENV === "production" && env.SMTP_HOST === "localhost") {
    throw new Error("No email server configured: set SMTP_HOST, SMTP_USER and SMTP_PASSWORD (or use Resend)");
  }
  smtp ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  await smtp.sendMail({ from: env.EMAIL_FROM, ...message });
}

/** Resend: needs a domain verified in Resend for EMAIL_FROM. */
async function sendWithResend(message: Rendered) {
  resend ??= new Resend(env.RESEND_API_KEY);
  const { error } = await resend.emails.send({ from: env.EMAIL_FROM, ...message });
  if (error) throw new Error(`Resend failed: ${error.message}`);
}

const providers = { smtp: sendWithSmtp, resend: sendWithResend };

/** Sends a transactional email through EMAIL_PROVIDER ("smtp" unless set to "resend"). */
export async function sendEmail({ to, subject, react }: Message) {
  const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
  await providers[env.EMAIL_PROVIDER]({ to, subject, html, text });
}
