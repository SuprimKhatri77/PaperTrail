import { describe, expect, mock, test } from "bun:test";

const captured: { error: Error; context: unknown }[] = [];
mock.module("@sentry/nextjs", () => ({
  captureException: (error: Error, context: unknown) => captured.push({ error, context }),
}));

const { redactEmails, reportEmailFailure } = await import("./report-failure");

describe("reportEmailFailure", () => {
  test("sends the error with its subject, but no address", async () => {
    const error = new Error("550 5.1.1 <Some.One+x@mail.example.com>: Recipient address rejected");
    await reportEmailFailure(error, "Reset your Hernehoraa password");

    expect(captured).toHaveLength(1);
    const [{ error: sent, context }] = captured;
    expect(sent.message).toBe("550 5.1.1 <[email]>: Recipient address rejected");
    expect(sent.stack).not.toContain("example.com");
    expect(context).toEqual({ tags: { area: "email" }, extra: { subject: "Reset your Hernehoraa password" } });
  });

  test("wraps a thrown non-error", async () => {
    captured.length = 0;
    await reportEmailFailure("Resend failed: bad key", "Confirm your email for Hernehoraa admin");
    expect(captured[0]?.error.message).toBe("Resend failed: bad key");
  });

  test("redactEmails leaves text without addresses alone", () => {
    expect(redactEmails("Resend failed: The hernehoraa.com domain is not verified")).toBe(
      "Resend failed: The hernehoraa.com domain is not verified",
    );
    expect(redactEmails("to: a@b.np, c.d@e.edu.np")).toBe("to: [email], [email]");
  });
});
