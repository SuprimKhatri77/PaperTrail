import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * Shown when a page left open across a deploy calls a server action: the new
 * build doesn't have it (Next answers "Server Action unavailable"), and only
 * a reload fixes it. Vercel's Skew Protection would avoid this, but it isn't
 * on the Hobby plan.
 */
export const staleDeployMessage = "Hernehoraa was updated while this page was open. Reload the page and try again.";

/** The message for a server action call that threw: `fallback` unless the page is from an older deploy. */
export function actionCallFailed(error: unknown, fallback: string) {
  return unstable_isUnrecognizedActionError(error) ? staleDeployMessage : fallback;
}
