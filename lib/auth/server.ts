import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { db } from "@/lib/db";
import { account, session, user, verification } from "@/lib/db/schema";
import { passwordChangedMessage, resetPasswordMessage, verifyEmailMessage } from "@/lib/email/messages";
import { describeRequest } from "@/lib/email/request-details";
import { reportEmailFailure } from "@/lib/email/report-failure";
import { sendEmail } from "@/lib/email/send";
import { env } from "@/lib/env";
import { isAllowedAdminEmail } from "./allowlist";
import { redisRateLimitStorage } from "./rate-limit";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const MIN_PASSWORD_LENGTH = 10;

/**
 * Emails are sent after the response so a request takes the same time
 * whether or not an email went out (no account enumeration by timing).
 */
function sendLater(message: Parameters<typeof sendEmail>[0]) {
  after(() =>
    sendEmail(message).catch((error) => {
      console.error("[auth] Email failed", { subject: message.subject, error });
      // Returned, so the request stays alive until the report is sent.
      return reportEmailFailure(error, message.subject);
    }),
  );
}

export const auth = betterAuth({
  appName: "Hernehoraa",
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
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }, request) => {
      sendLater({
        to: user.email,
        ...resetPasswordMessage({
          user,
          url,
          expiresIn: "1 hour",
          minPasswordLength: MIN_PASSWORD_LENGTH,
          request: describeRequest(request?.headers),
          siteUrl: env.SITE_URL,
        }),
      });
    },
    onPasswordReset: async ({ user }, request) => {
      sendLater({
        to: user.email,
        ...passwordChangedMessage({
          user,
          how: "reset",
          request: describeRequest(request?.headers),
          siteUrl: env.SITE_URL,
        }),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: DAY,
    sendVerificationEmail: async ({ user, url }, request) => {
      sendLater({
        to: user.email,
        ...verifyEmailMessage({
          user,
          url,
          expiresIn: "24 hours",
          request: describeRequest(request?.headers),
          siteUrl: env.SITE_URL,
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

  hooks: {
    // A changed password always signs the other devices out, whatever the request asks: the flag comes from the browser.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/change-password") return;
      return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
    }),
    // A password changed on the account page gets the same notice as a reset
    // (onPasswordReset only covers the emailed-link flow).
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/change-password" || isAPIError(ctx.context.returned)) return;
      const user = ctx.context.newSession?.user ?? ctx.context.session?.user;
      if (!user) return;
      sendLater({
        to: user.email,
        ...passwordChangedMessage({
          user,
          how: "changed",
          request: describeRequest(ctx.headers),
          siteUrl: env.SITE_URL,
        }),
      });
    }),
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
