"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

// Renders its own document without globals.css, so styles are inline and
// follow the OS colour scheme.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          background: "light-dark(#f7f6f2, #131311)",
          color: "light-dark(#1b1a17, #ecebe5)",
          colorScheme: "light dark",
        }}
      >
        <title>Something went wrong · PaperTrail</title>
        <main style={{ maxWidth: 440, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, fontWeight: 500, margin: 0 }}>
            PaperTrail could not load
          </h1>
          <p style={{ opacity: 0.75, lineHeight: 1.6 }}>
            Something failed while loading the page. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 16,
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid currentColor",
              background: "transparent",
              color: "inherit",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
