import { Button, Column, Hr, Link, Row, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

import { colors, EmailLayout, emailText, fonts, monoLabel } from "./layout";

export type AccountEmailProps = {
  preview: string;
  eyebrow: string;
  /** The heading, with the words to highlight in `marked`: "Confirm" + "your email." */
  heading: { lead: string; marked: string };
  greetingName: string;
  /** Paragraphs under the greeting. */
  intro: ReactNode[];
  action?: { label: string; url: string; expiresIn?: string };
  /** A code to type in (the sign-in code), shown large instead of a button. */
  code?: { value: string; expiresIn: string };
  /** "What happens next": short steps, numbered 01, 02… */
  steps?: string[];
  /** Label and value rows: account, time, device, place. Empty values are left out. */
  details: [string, string | null][];
  /** The "Didn't ask for this?" strip. */
  notYou: { title: string; body: ReactNode };
  siteUrl: string;
  reason: string;
};

/**
 * One account email: heading, why you got it, a button, what happens next,
 * the request's details and what to do if it wasn't you. Used for email
 * confirmation, password reset and the password-changed notice.
 */
export function AccountEmail({
  preview,
  eyebrow,
  heading,
  greetingName,
  intro,
  action,
  code,
  steps,
  details,
  notYou,
  siteUrl,
  reason,
}: AccountEmailProps) {
  const rows = details.filter((row): row is [string, string] => Boolean(row[1]));
  return (
    <EmailLayout preview={preview} eyebrow={eyebrow} siteUrl={siteUrl} reason={reason}>
      <Text
        style={{
          fontSize: 26,
          lineHeight: "34px",
          fontWeight: 500,
          letterSpacing: "-0.02em",
          color: colors.ink,
          margin: "0 0 20px",
        }}
      >
        {heading.lead} <span style={{ backgroundColor: colors.marker, padding: "0 4px" }}>{heading.marked}</span>
      </Text>
      <Text style={emailText}>Hi {greetingName},</Text>
      {intro.map((paragraph, index) => (
        <Text key={index} style={emailText}>
          {paragraph}
        </Text>
      ))}

      {action ? (
        <Section style={{ margin: "24px 0 8px" }}>
          <Button
            href={action.url}
            style={{
              backgroundColor: colors.ink,
              color: "#fafafa",
              fontSize: 14,
              fontWeight: 500,
              padding: "12px 20px",
              textDecoration: "none",
              display: "inline-block",
            }}
          >
            {action.label} →
          </Button>
          {action.expiresIn ? (
            <Text style={{ ...monoLabel, margin: "10px 0 0" }}>The link expires in {action.expiresIn}.</Text>
          ) : null}
        </Section>
      ) : null}

      {code ? (
        <Section style={{ margin: "24px 0 8px" }}>
          <Text
            style={{
              fontFamily: fonts.mono,
              fontSize: 32,
              lineHeight: "40px",
              letterSpacing: "0.3em",
              color: colors.ink,
              backgroundColor: colors.marker,
              display: "inline-block",
              padding: "6px 14px",
              margin: 0,
            }}
          >
            {code.value}
          </Text>
          <Text style={{ ...monoLabel, margin: "10px 0 0" }}>The code expires in {code.expiresIn}.</Text>
        </Section>
      ) : null}

      {steps?.length ? (
        <Section style={{ margin: "28px 0 0" }}>
          <Text style={{ ...monoLabel, margin: "0 0 10px" }}>what happens next</Text>
          {steps.map((step, index) => (
            <Row key={step} style={{ marginBottom: 8 }}>
              <Column style={{ width: 32, verticalAlign: "top" }}>
                <Text style={{ ...monoLabel, lineHeight: "22px" }}>{String(index + 1).padStart(2, "0")}</Text>
              </Column>
              <Column style={{ verticalAlign: "top" }}>
                <Text style={{ ...emailText, fontSize: 14, lineHeight: "22px", margin: 0 }}>{step}</Text>
              </Column>
            </Row>
          ))}
        </Section>
      ) : null}

      {rows.length ? (
        <Section style={{ margin: "24px 0 0" }}>
          <Text style={{ ...monoLabel, margin: "0 0 6px" }}>request details</Text>
          <Section style={{ borderTop: `1px solid ${colors.line}` }}>
            {rows.map(([label, value]) => (
              <Row key={label} style={{ borderBottom: `1px solid ${colors.line}` }}>
                <Column style={{ width: 110, padding: "9px 0", verticalAlign: "top" }}>
                  <Text style={{ ...monoLabel, lineHeight: "20px" }}>{label}</Text>
                </Column>
                <Column style={{ padding: "9px 0", verticalAlign: "top" }}>
                  <Text
                    style={{ fontSize: 14, lineHeight: "20px", color: colors.ink, margin: 0, wordBreak: "break-word" }}
                  >
                    {value}
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>
        </Section>
      ) : null}

      {/* Alerts on the site are a strip with a bar on the left; same here. */}
      <Section style={{ margin: "24px 0 0", borderLeft: `2px solid ${colors.ink}`, paddingLeft: 14 }}>
        <Text style={{ fontSize: 14, lineHeight: "22px", fontWeight: 600, color: colors.ink, margin: "0 0 4px" }}>
          {notYou.title}
        </Text>
        <Text style={{ ...emailText, fontSize: 14, lineHeight: "22px", margin: 0 }}>{notYou.body}</Text>
      </Section>

      {/* The copy-paste fallback is for one-time links (they expire); a plain sign-in link doesn't need it. */}
      {action?.expiresIn ? (
        <>
          <Hr style={{ borderColor: colors.line, margin: "28px 0 16px" }} />
          <Text style={{ fontSize: 12.5, lineHeight: "19px", color: colors.muted, margin: "0 0 20px" }}>
            Button not working? Copy this link into your browser:
            <br />
            <Link
              href={action.url}
              style={{ color: colors.ink, wordBreak: "break-all", fontFamily: fonts.mono, fontSize: 12 }}
            >
              {action.url}
            </Link>
          </Text>
        </>
      ) : (
        <Section style={{ height: 20 }} />
      )}
    </EmailLayout>
  );
}
