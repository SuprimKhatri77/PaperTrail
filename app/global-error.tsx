"use client";

import { useEffect, useLayoutEffect } from "react";

import { ErrorState } from "@/components/error-state";
import { fontVariables } from "@/lib/fonts";
import { reportError } from "@/lib/report-error";
import { isThemePreference, resolveTheme, THEME_STORAGE_KEY, themeScript } from "@/lib/theme";
import "./globals.css";

/**
 * When the root layout itself fails, this replaces the whole document, so it brings the site's own styles, fonts
 * and theme (the visitor's light or dark choice) and shows the same framed note as any other error page.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error);
  }, [error]);
  // React renders this page in the browser when the layout fails there, and a <script> it renders doesn't run:
  // set the visitor's theme here too (the head script still covers a page that failed on the server).
  useLayoutEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {}
    const preference = isThemePreference(stored) ? stored : "system";
    document.documentElement.dataset.theme = resolveTheme(
      preference,
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  }, []);

  return (
    <html lang="en" suppressHydrationWarning className={`${fontVariables} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <title>Something went wrong · Hernehoraa</title>
      </head>
      <body className="flex min-h-full flex-col">
        <ErrorState error={error} retry={retry} />
      </body>
    </html>
  );
}
