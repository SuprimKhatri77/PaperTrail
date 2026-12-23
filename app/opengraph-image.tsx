import { ImageResponse } from "next/og";

import { ShareLogo, shareImageSize, shareImageType, sharePalette } from "@/components/site/share-image";
import { site } from "@/lib/site";

export const alt = `${site.name}: exam aayo? Herne hora. Past papers and notes for your course or class`;
export const size = shareImageSize;
export const contentType = shareImageType;

const { background, raised, ink, inkMuted, line, marker } = sharePalette;

const rows = [
  ["2024", "Fall · Regular", "PDF"],
  ["2023", "Spring · Back", "PDF"],
  ["2023", "Fall · Regular", "PDF"],
];

/** Site-wide share card: the logo, the hero line (with its marker highlight) and a sample papers table. */
export default function Image() {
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
        {rows.map(([year, exam, kind], index) => (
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
    size,
  );
}
