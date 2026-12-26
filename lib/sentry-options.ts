// Options shared by the browser, Node and edge Sentry setups. Sentry is on only in a Vercel deployment (production or
// preview, which staging is) with a DSN: local runs, the dev server and the production builds the e2e specs start,
// send nothing, so their errors and spans don't show up as the live site's.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
// The browser only sees NEXT_PUBLIC_ variables: next.config passes VERCEL_ENV on under that name.
const vercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV;

export const sentryOptions = {
  dsn,
  enabled: Boolean(dsn && vercelEnv),
  environment: vercelEnv,
  sendDefaultPii: false,
  tracesSampleRate: 0.1,
};
