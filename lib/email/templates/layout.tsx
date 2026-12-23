import { Body, Column, Container, Head, Html, Img, Link, Preview, Row, Section, Text } from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";

/*
 * Email version of the landing's look: warm grey page, a framed panel with
 * sharp corners and hairlines, a mono strip on top, ink text and the yellow
 * marker. Email clients ignore stylesheets and web fonts, so everything is
 * inline and the fonts fall back to the system's.
 */
export const colors = {
  page: "#f5f5f0",
  panel: "#fafaf7",
  sunken: "#ecece5",
  line: "#d6d6cf",
  ink: "#18181b",
  soft: "#3f3f46",
  muted: "#71717a",
  marker: "#f1f47e",
} as const;

export const fonts = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
} as const;

export const emailText: CSSProperties = {
  fontSize: 15,
  lineHeight: "24px",
  color: colors.soft,
  margin: "0 0 16px",
};

export const monoLabel: CSSProperties = {
  fontFamily: fonts.mono,
  fontSize: 11,
  lineHeight: "16px",
  color: colors.muted,
  margin: 0,
};

export function EmailLayout({
  preview,
  eyebrow,
  siteUrl,
  reason,
  children,
}: {
  preview: string;
  /** Mono strip at the top of the panel, e.g. "password reset". */
  eyebrow: string;
  siteUrl: string;
  /** Why this address got the email, under the panel. */
  reason: string;
  children: ReactNode;
}) {
  const site = siteUrl.replace(/\/$/, "");
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: colors.page, margin: 0, padding: "40px 12px", fontFamily: fonts.sans }}>
        <Container style={{ maxWidth: 560, width: "100%" }}>
          {/* Header: the logo tile and an "admin" label, outside the panel like the site's nav. */}
          <Section style={{ marginBottom: 16 }}>
            <Row>
              <Column style={{ width: 36, verticalAlign: "middle" }}>
                <Img src={`${site}/icon-192.png`} width={28} height={28} alt="" style={{ display: "block" }} />
              </Column>
              <Column style={{ verticalAlign: "middle" }}>
                <Text style={{ fontSize: 15, fontWeight: 600, color: colors.ink, margin: 0, letterSpacing: "-0.01em" }}>
                  Hernehoraa
                </Text>
              </Column>
              <Column style={{ verticalAlign: "middle", textAlign: "right" }}>
                <Text style={monoLabel}>/ admin</Text>
              </Column>
            </Row>
          </Section>

          <Section style={{ backgroundColor: colors.panel, border: `1px solid ${colors.line}` }}>
            <Section
              style={{ borderBottom: `1px solid ${colors.line}`, padding: "10px 28px", backgroundColor: colors.sunken }}
            >
              <Text style={monoLabel}>{eyebrow}</Text>
            </Section>
            <Section style={{ padding: "28px 28px 8px" }}>{children}</Section>
          </Section>

          <Section style={{ padding: "20px 4px 0" }}>
            <Text style={{ ...monoLabel, margin: "0 0 8px" }}>
              <Link href={site} style={{ color: colors.muted, textDecoration: "underline" }}>
                Hernehoraa
              </Link>{" "}
              · free past papers and notes
            </Text>
            <Text style={{ fontSize: 12, lineHeight: "18px", color: colors.muted, margin: 0 }}>{reason}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
