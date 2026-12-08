import "server-only";

import { render } from "@react-email/components";
import nodemailer, { type Transporter } from "nodemailer";
import type { ReactElement } from "react";
import { Resend } from "resend";

import { env } from "@/lib/env";

type Message = { to: string; subject: string; react: ReactElement };

let smtp: Transporter | undefined;
let resend: Resend | undefined;

/**
 * Sends a transactional email. Resend when RESEND_API_KEY is set (production);
 * otherwise SMTP_URL, which points at Mailpit locally.
 */
export async function sendEmail({ to, subject, react }: Message) {
  const [html, text] = await Promise.all([
    render(react),
    render(react, { plainText: true }),
  ]);

  if (env.RESEND_API_KEY) {
    resend ??= new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html, text });
    if (error) throw new Error(`Resend failed: ${error.message}`);
    return;
  }

  if (env.NODE_ENV === "production" && new URL(env.SMTP_URL).hostname === "localhost") {
    throw new Error("No email provider configured: set RESEND_API_KEY in production");
  }

  smtp ??= nodemailer.createTransport(env.SMTP_URL);
  await smtp.sendMail({ from: env.EMAIL_FROM, to, subject, html, text });
}
