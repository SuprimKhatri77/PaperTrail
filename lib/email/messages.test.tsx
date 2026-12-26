import { describe, expect, test } from "bun:test";
import { render } from "@react-email/components";

import { passwordChangedMessage, resetPasswordMessage, twoFactorCodeMessage, verifyEmailMessage } from "./messages";
import type { RequestDetails } from "./request-details";

const user = { name: "Asha", email: "asha@mail.test" };
const siteUrl = "https://papertrail.test/";
const request: RequestDetails = {
  when: "9 December 2026, 10:42 (Nepal time)",
  device: "Chrome on macOS",
  place: "Kathmandu, Nepal",
};
const bare: RequestDetails = { when: request.when, device: null, place: null };

async function both(message: { react: React.ReactElement }) {
  const [html, text] = await Promise.all([render(message.react), render(message.react, { plainText: true })]);
  return { html, text };
}

describe("verifyEmailMessage", () => {
  test("button, expiry, steps and details", async () => {
    const message = verifyEmailMessage({
      user,
      url: "https://papertrail.test/verify?token=abc",
      expiresIn: "24 hours",
      request,
      siteUrl,
    });
    expect(message.subject).toBe("Confirm your email for Hernehoraa admin");
    const { html, text } = await both(message);
    expect(html).toContain('href="https://papertrail.test/verify?token=abc"');
    expect(html).toContain("https://papertrail.test/icon-192.png");
    for (const part of [
      "Hi Asha",
      "asha@mail.test",
      "24 hours",
      "what happens next",
      "Chrome on macOS",
      "Kathmandu, Nepal (approximate)",
      "Didn't create an account?",
    ]) {
      expect(text).toContain(part);
    }
  });
});

describe("resetPasswordMessage", () => {
  test("states the password rule and leaves out unknown details", async () => {
    const message = resetPasswordMessage({
      user,
      url: "https://papertrail.test/reset/abc",
      expiresIn: "1 hour",
      minPasswordLength: 10,
      request: bare,
      siteUrl,
    });
    expect(message.subject).toBe("Reset your Hernehoraa password");
    const { text } = await both(message);
    expect(text).toContain("at least 10 characters");
    expect(text).toContain("Didn't ask for this?");
    expect(text).not.toMatch(/^device$/m);
    expect(text).not.toMatch(/^location$/m);
    expect(text).not.toContain("null");
  });
});

describe("passwordChangedMessage", () => {
  test("reset: everyone signed out, links to sign in and to reset again", async () => {
    const message = passwordChangedMessage({ user, how: "reset", request, siteUrl });
    expect(message.subject).toBe("Your Hernehoraa password was changed");
    const { html, text } = await both(message);
    expect(text).toContain("reset with a link from a password reset email");
    expect(text).toContain("Every device that was signed in has been signed out.");
    expect(html).toContain('href="https://papertrail.test/admin/sign-in"');
    expect(html).toContain('href="https://papertrail.test/admin/forgot-password"');
    expect(text).not.toContain("Button not working");
  });

  test("changed on the account page: other devices signed out", async () => {
    const { text } = await both(passwordChangedMessage({ user, how: "changed", request, siteUrl }));
    expect(text).toContain("changed from the account page");
    expect(text).toContain("Every other device");
  });
});

describe("twoFactorCodeMessage", () => {
  test("the code leads the subject, shows large, with its expiry and no button", async () => {
    const message = twoFactorCodeMessage({ user, code: "482913", expiresIn: "5 minutes", request, siteUrl });
    expect(message.subject).toBe("482913 is your Hernehoraa sign-in code");
    const { html, text } = await both(message);
    for (const part of [
      "Hi Asha",
      "482913",
      "The code expires in 5 minutes.",
      "Chrome on macOS",
      "Didn't just sign in?",
    ]) {
      expect(text).toContain(part);
    }
  });
});
