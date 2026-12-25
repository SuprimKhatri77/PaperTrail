import { ImageResponse } from "next/og";

import { logoHighlight, logoPaths, logoPupil, logoViewBox } from "@/components/logo";
import { site } from "@/lib/site";

/*
 * The share card a link shows when it's pasted into Messenger, Viber, WhatsApp or X: the site-wide one
 * (app/opengraph-image.tsx), one per catalog page (the opengraph-image.tsx files under app/(site)/) and the tools',
 * drawn on white in the landing's light palette with the logo. The main and catalog pages show a screenshot of the
 * page instead once one is taken (share-screenshot.ts); these cards stay for papers and notes, and until then. Images are rendered by Satori, which lays out only flex boxes, so every box
 * with more than one child says `display: flex`.
 */

export const shareImageSize = { width: 1200, height: 630 };
export const shareImageType = "image/png";

// White, with the landing's light palette (globals.css): a chat's preview shows it as a bright card in light and dark
// mode alike.
export const sharePalette = {
  background: "#ffffff",
  raised: "#fafaf7",
  ink: "#27272a",
  inkMuted: "#67676f",
  line: "#d6d6cf",
  marker: "rgb(236 239 90 / 0.7)",
};
const { background, raised, ink, inkMuted, line, marker } = sharePalette;

/** The logo and the site's name, top left on every card. */
export function ShareLogo() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}>
      <svg viewBox={logoViewBox} width={40} height={40}>
        <path d={logoPaths.rims} fill={ink} />
        <path d={logoPaths.eyes} fill={logoHighlight} />
        <path d={logoPaths.pupils} fill={logoPupil} />
        <path d={logoPaths.paper} fill={ink} fillRule="evenodd" />
        <path d={logoPaths.fold} fill={ink} opacity={0.45} />
      </svg>
      {site.name}
    </div>
  );
}

/** Cuts text past `max` characters at a word, with an ellipsis, so a long name can't run off the card. */
export function clampText(text: string, max: number) {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.:;·–-]+$/, "")}…`;
}

/**
 * Browsers, chat apps and Vercel's CDN keep a share image for an hour (ImageResponse's own default is max-age=0, so
 * every link preview and crawler drew it again).
 */
export const shareImageCacheControl = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";

/** Long names get a smaller size so they still fit on two lines. */
function titleSize(title: string) {
  if (title.length <= 26) return 76;
  if (title.length <= 44) return 64;
  return 54;
}

export type ShareCard = {
  /** What kind of page it is, above the title: "Question paper", "Subject". */
  eyebrow: string;
  /** The page's name, largest: the subject, program, university or class. */
  title: string;
  /** The one thing that sets this page apart, with the hero's marker: a paper's exam, a note's unit. */
  highlight?: string | null;
  /** Where it belongs: "BCA Semester 1 at Pokhara University". */
  context?: string | null;
  /** Short facts in the strip at the bottom: "12 question papers", "PDF · 1.2 MB". */
  facts: string[];
};

export function shareImage({ eyebrow, title, highlight, context, facts }: ShareCard) {
  const name = clampText(title, 80);
  const size = titleSize(name);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background,
        padding: "56px 72px",
        fontFamily: "sans-serif",
        color: ink,
      }}
    >
      <ShareLogo />

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", fontSize: 24, color: inkMuted, fontFamily: "monospace" }}>
          {clampText(eyebrow, 60)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: size,
            fontWeight: 600,
            letterSpacing: -2,
            lineHeight: 1.08,
          }}
        >
          {name}
        </div>
        {highlight ? (
          <div style={{ display: "flex", fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
            <span style={{ background: marker, padding: "0 10px" }}>{clampText(highlight, 48)}</span>
          </div>
        ) : null}
        {context ? (
          <div style={{ display: "flex", fontSize: 30, color: inkMuted }}>{clampText(context, 110)}</div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          border: `1px solid ${line}`,
          background: raised,
          fontSize: 22,
        }}
      >
        {facts.slice(0, 3).map((fact, index) => (
          <div
            key={fact}
            style={{
              display: "flex",
              padding: "16px 24px",
              borderLeft: index === 0 ? "none" : `1px solid ${line}`,
            }}
          >
            {clampText(fact, 32)}
          </div>
        ))}
        <div
          style={{
            display: "flex",
            marginLeft: "auto",
            padding: "16px 24px",
            color: inkMuted,
            fontFamily: "monospace",
            fontSize: 20,
          }}
        >
          {new URL(site.url).host}
        </div>
      </div>
    </div>,
    { ...shareImageSize, headers: { "cache-control": shareImageCacheControl } },
  );
}

const siteCardRows = [
  ["2024", "Fall · Regular", "PDF"],
  ["2023", "Spring · Back", "PDF"],
  ["2023", "Fall · Regular", "PDF"],
];

/** The site-wide card: the logo, the hero line (with its marker highlight) and a sample papers table. */
export function siteCard() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background,
        padding: "64px 72px",
        fontFamily: "sans-serif",
        color: ink,
      }}
    >
      <ShareLogo />

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05 }}>
          Exam aayo?&nbsp;<span style={{ background: marker, padding: "0 8px" }}>Herne hora.</span>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: inkMuted }}>
          Past papers by year and notes by unit, for your course or class.
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          border: `1px solid ${line}`,
          background: raised,
          fontSize: 22,
        }}
      >
        {siteCardRows.map(([year, exam, kind], index) => (
          <div
            key={`${year}-${exam}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 32,
              padding: "14px 24px",
              borderTop: index === 0 ? "none" : `1px solid ${line}`,
            }}
          >
            <div style={{ display: "flex", width: 80, color: inkMuted, fontFamily: "monospace" }}>{year}</div>
            <div style={{ display: "flex", flex: 1 }}>{exam}</div>
            <div style={{ display: "flex", color: inkMuted, fontSize: 18 }}>{kind}</div>
          </div>
        ))}
      </div>
    </div>,
    { ...shareImageSize, headers: { "cache-control": shareImageCacheControl } },
  );
}
