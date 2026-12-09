// Options shared by the browser, Node and edge Sentry setups. With no DSN,
// Sentry stays off: nothing is initialised or sent.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const sentryOptions = {
  dsn,
  enabled: Boolean(dsn),
  // The browser only sees NEXT_PUBLIC_ variables; Vercel exposes its
  // environment (production, preview) under both names.
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0,
};
