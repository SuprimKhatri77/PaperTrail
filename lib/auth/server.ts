import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor as twoFactorPlugin } from "better-auth/plugins";
import { after } from "next/server";
import { db } from "@/lib/db";
import { account, session, twoFactor, user, verification } from "@/lib/db/schema";
import {
  passwordChangedMessage,
  resetPasswordMessage,
  twoFactorCodeMessage,
  verifyEmailMessage,
} from "@/lib/email/messages";
import { describeRequest } from "@/lib/email/request-details";
import { reportEmailFailure } from "@/lib/email/report-failure";
import { sendEmail } from "@/lib/email/send";
import { env } from "@/lib/env";
import { isAllowedAdminEmail } from "./allowlist";
import { redisRateLimitStorage } from "./rate-limit";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const MIN_PASSWORD_LENGTH = 10;
/** How long an emailed sign-in code works, in minutes. */
const CODE_MINUTES = 5;
/** The longest name an account can have: it's shown in the panel and in emails. */
export const MAX_NAME_LENGTH = 80;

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
    schema: { user, session, account, verification, twoFactor },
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
    // Signs in only an account whose email isn't confirmed yet (a new sign-up), without the second step: the link
    // came to that inbox, which is what the emailed code proves too. Better Auth ignores it once confirmed.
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
      // Two-step sign-in: a few codes sent, and a few tries at each kind, a minute.
      "/two-factor/send-otp": { window: 60, max: 5 },
      "/two-factor/verify-otp": { window: 60, max: 5 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 },
      "/two-factor/enable": { window: 60, max: 5 },
      "/two-factor/generate-backup-codes": { window: 60, max: 5 },
    },
    customStorage: redisRateLimitStorage,
  },

  hooks: {
    // A changed password always signs the other devices out, whatever the request asks: the flag comes from the browser.
    before: createAuthMiddleware(async (ctx) => {
      // Two-step sign-in stays on for every admin: the plugin's "turn it off" is refused, whoever asks.
      if (ctx.path === "/two-factor/disable") {
        throw new APIError("FORBIDDEN", { message: "Two-step sign-in stays on for admin accounts." });
      }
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
          // The name goes in the confirmation email, to an address the person signing up may not own.
          if (newUser.name.trim().length > MAX_NAME_LENGTH) {
            throw new APIError("BAD_REQUEST", { message: `Use a name of up to ${MAX_NAME_LENGTH} characters.` });
          }
          // Two-step sign-in from the start (the plugin's own default is off).
          return { data: { ...newUser, twoFactorEnabled: true } };
        },
      },
    },
  },

  plugins: [
    /*
     * Two-step sign-in for admins: after the password, a code emailed to the account (the default, which needs no
     * set-up), from an authenticator app, or one of ten backup codes, the app and codes set up on the account page.
     * No "trust this device": every sign-in asks. nextCookies stays last, so its cookie handling sees the others'.
     */
    twoFactorPlugin({
      issuer: "Hernehoraa",
      otpOptions: {
        period: CODE_MINUTES,
        storeOTP: "hashed",
        allowedAttempts: 5,
        sendOTP: ({ user, otp }, ctx) => {
          sendLater({
            to: user.email,
            ...twoFactorCodeMessage({
              user,
              code: otp,
              expiresIn: `${CODE_MINUTES} minutes`,
              request: describeRequest(ctx?.request?.headers ?? ctx?.headers),
              siteUrl: env.SITE_URL,
            }),
          });
        },
      },
      backupCodeOptions: { amount: 10, length: 10 },
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
