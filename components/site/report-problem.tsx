"use client";

import type { MouseEvent, ReactNode } from "react";

import { sentryOptions } from "@/lib/sentry-options";
import { site } from "@/lib/site";

const mailHref = `mailto:${site.email}?subject=${encodeURIComponent("A problem on Hernehoraa")}`;

/**
 * "Report a problem": on the live site and staging (where Sentry is on) it opens Sentry's feedback form, which can
 * attach a screenshot and lands beside the errors; elsewhere, or if that fails to load, it's an email to us.
 * Sentry's form is only set up on the first click, so pages carry nothing extra until then.
 */
export function ReportProblem({
  className,
  children = "Report a problem",
}: {
  className?: string;
  children?: ReactNode;
}) {
  async function openForm(event: MouseEvent<HTMLAnchorElement>) {
    if (!sentryOptions.enabled) return;
    event.preventDefault();
    try {
      const Sentry = await import("@sentry/nextjs");
      let feedback = Sentry.getFeedback();
      if (!feedback) {
        feedback = Sentry.feedbackIntegration({
          autoInject: false,
          showBranding: false,
          enableScreenshot: true,
          formTitle: "Report a problem",
          messageLabel: "What went wrong?",
          messagePlaceholder: "What were you doing, and what happened? (A screenshot helps.)",
          submitButtonLabel: "Send",
          successMessageText: "Thanks! We'll look into it.",
          nameLabel: "Name (optional)",
          emailLabel: "Email (optional, if you'd like a reply)",
          // The site's ink and surfaces (app/globals.css), not Sentry's purple.
          themeLight: {
            background: "#ffffff",
            foreground: "#27272a",
            accentBackground: "#27272a",
            accentForeground: "#ffffff",
          },
          themeDark: {
            background: "#141414",
            foreground: "#e4e4e7",
            accentBackground: "#e4e4e7",
            accentForeground: "#0f0f0f",
          },
        });
        Sentry.addIntegration(feedback);
      }
      // The site's own light or dark choice, which needn't be the system's.
      feedback.setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
      const form = await feedback.createForm({
        onFormClose: () => form.removeFromDom(),
        onFormSubmitted: () => form.removeFromDom(),
      });
      form.appendToDom();
      form.open();
    } catch {
      window.location.href = mailHref;
    }
  }

  return (
    <a href={mailHref} onClick={(event) => void openForm(event)} className={className}>
      {children}
    </a>
  );
}
