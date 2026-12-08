import { Button, Link, Text } from "@react-email/components";

import { EmailLayout, emailButton, emailText } from "./layout";

/** One message, one button: used for verification and password reset. */
export function ActionEmail({
  preview,
  greetingName,
  body,
  actionLabel,
  url,
  expiresIn,
}: {
  preview: string;
  greetingName: string;
  body: string;
  actionLabel: string;
  url: string;
  expiresIn: string;
}) {
  return (
    <EmailLayout preview={preview}>
      <Text style={emailText}>Hi {greetingName},</Text>
      <Text style={emailText}>{body}</Text>
      <Button href={url} style={emailButton}>
        {actionLabel}
      </Button>
      <Text style={{ ...emailText, fontSize: 13, color: "#6b665c", margin: "20px 0 0" }}>
        The link works for {expiresIn}. If the button does not open, paste this into your
        browser:
        <br />
        <Link href={url} style={{ color: "#1b1a17", wordBreak: "break-all" }}>
          {url}
        </Link>
      </Text>
    </EmailLayout>
  );
}
