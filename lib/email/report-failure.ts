import "server-only";

// Anything shaped like an address: SMTP and Resend errors often quote the recipient ("550 <x@y.com>: rejected").
const EMAIL = /[^\s<>"'()[\]@,;:]+@[^\s<>"'()[\]@,;:]+\.[a-z]{2,}/gi;

export function redactEmails(text: string) {
  return text.replace(EMAIL, "[email]");
}

/**
 * Sends a failed email to Sentry, tagged area:email, with the message's subject but not its recipient (personal
 * data): addresses in the error's message and stack are replaced with "[email]".
 *
 * Sentry loads on the first failure, not with this module: under Bun (the tests) @sentry/nextjs resolves to its Bun
 * build, which needs @sentry/bun, so a static import broke every test that loads the auth server.
 */
export async function reportEmailFailure(error: unknown, subject: string) {
  const original = error instanceof Error ? error : new Error(String(error));
  const scrubbed = new Error(redactEmails(original.message));
  scrubbed.name = original.name;
  if (original.stack) scrubbed.stack = redactEmails(original.stack);
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureException(scrubbed, { tags: { area: "email" }, extra: { subject } });
}
