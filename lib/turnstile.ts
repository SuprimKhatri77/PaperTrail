import "server-only";

import { env } from "@/lib/env";

/*
 * Cloudflare Turnstile on the "send a paper" upload. The form's widget gives
 * the browser a token; the upload's sign request sends it, and the server
 * redeems it here once (Cloudflare refuses a token used twice or older than
 * five minutes). Without both keys there's no captcha and every check passes.
 *
 * Not checked: the token's hostname and action. Cloudflare only gives tokens
 * to the widget's own hostnames, and this is the site's only widget; its test
 * keys (used locally) answer with other values.
 */

const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type Keys = { site?: string; secret?: string };

/**
 * Whether the token proves a person; true when Turnstile isn't set up (`keys`
 * defaults to the environment's). Fails closed if Cloudflare can't be asked.
 */
export async function passesTurnstile(
  token: unknown,
  ip: string | null,
  keys: Keys = { site: env.TURNSTILE_SITE_KEY, secret: env.TURNSTILE_SECRET_KEY },
): Promise<boolean> {
  if (!keys.site || !keys.secret) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: keys.secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const response = await fetch(siteverify, { method: "POST", body, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) {
      console.error("[turnstile] Siteverify answered", response.status);
      return false;
    }
    const result = (await response.json()) as { success?: unknown; "error-codes"?: unknown };
    const codes = Array.isArray(result["error-codes"]) ? result["error-codes"] : [];
    // A bad secret or Cloudflare's own failure is ours to fix; a bad token is the visitor's.
    if (codes.some((code) => code === "invalid-input-secret" || code === "internal-error"))
      console.error("[turnstile] Siteverify refused", codes);
    return result.success === true;
  } catch (error) {
    console.error("[turnstile] Siteverify unreachable", error);
    return false;
  }
}

export const turnstileFailedMessage =
  "We couldn't check that you're a person. Wait for the check above the button to finish, then try again.";
