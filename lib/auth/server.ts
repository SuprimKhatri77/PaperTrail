import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { createElement } from "react";

import { db } from "@/lib/db";
import { account, session, user, verification } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/send";
import { ActionEmail } from "@/lib/email/templates/action-email";
import { env } from "@/lib/env";
import { isAllowedAdminEmail } from "./allowlist";
import { redisRateLimitStorage } from "./rate-limit";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/**
 * Emails are sent after the response so a request takes the same time
 * whether or not an email went out (no account enumeration by timing).
 */
function sendLater(message: Parameters<typeof sendEmail>[0]) {
  after(() =>
    sendEmail(message).catch((error) => {
      console.error("[auth] Email failed", { subject: message.subject, error });
    }),
  );
}

export const auth = betterAuth({
  appName: "PaperTrail",
  baseURL: env.SITE_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.SITE_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  advanced: {
    database: { generateId: "uuid" },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      sendLater({
        to: user.email,
        subject: "Reset your PaperTrail password",
        react: createElement(ActionEmail, {
          preview: "Choose a new password for your admin account",
          greetingName: user.name,
          body: "Someone asked to reset the password for your PaperTrail admin account. Choose a new one with the button below.",
          actionLabel: "Choose a new password",
          url,
          expiresIn: "1 hour",
        }),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: DAY,
    sendVerificationEmail: async ({ user, url }) => {
      sendLater({
        to: user.email,
        subject: "Confirm your PaperTrail admin email",
        react: createElement(ActionEmail, {
          preview: "Confirm your email to finish setting up your admin account",
          greetingName: user.name,
          body: "Confirm this email address to finish setting up your PaperTrail admin account.",
          actionLabel: "Confirm email",
          url,
          expiresIn: "24 hours",
        }),
      });
    },
  },

  session: {
    expiresIn: 7 * DAY,
    updateAge: DAY,
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: HOUR, max: 5 },
      "/request-password-reset": { window: HOUR, max: 5 },
      "/send-verification-email": { window: HOUR, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
    customStorage: redisRateLimitStorage,
  },

  databaseHooks: {
    user: {
      create: {
        // Accounts can only be created for allowlisted admin emails, whatever
        // route the request came through.
        before: async (newUser) => {
          if (!isAllowedAdminEmail(newUser.email, env.ADMIN_EMAILS)) {
            throw new APIError("FORBIDDEN", {
              message: "This email cannot create an admin account.",
            });
          }
        },
      },
    },
  },

  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
