import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

export function EmailLayout({
  preview,
  children,
}: {
  preview: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#f7f6f2", margin: 0, padding: "32px 0", fontFamily: font }}>
        <Container
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e4e2dc",
            borderRadius: 12,
            maxWidth: 480,
            padding: "32px 32px 24px",
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: 600, color: "#1b1a17", margin: "0 0 24px" }}>
            PaperTrail
          </Text>
          <Section>{children}</Section>
          <Hr style={{ borderColor: "#ebe9e3", margin: "28px 0 16px" }} />
          <Text style={{ fontSize: 12, lineHeight: "18px", color: "#6b665c", margin: 0 }}>
            You are receiving this because this address was used for a PaperTrail admin
            account. If that was not you, you can ignore this email.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const emailText = {
  fontSize: 15,
  lineHeight: "24px",
  color: "#3f3b35",
  margin: "0 0 16px",
} as const;

export const emailButton = {
  backgroundColor: "#1b1a17",
  borderRadius: 8,
  color: "#fcfbf8",
  display: "inline-block",
  fontSize: 14,
  fontWeight: 500,
  padding: "10px 18px",
  textDecoration: "none",
} as const;
