import { ImageResponse } from "next/og";

import { site } from "@/lib/site";

export const alt = `${site.name}: past papers and notes, sorted`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const paper = "#f7f6f2";
const ink = "#1b1a17";
const inkSoft = "#57534b";
const line = "rgba(27, 26, 23, 0.14)";
const highlight = "#f3ea78";

/** Site-wide share card: the paper-and-ink look with the highlighter stroke. */
export default function Image() {
  const corner = { position: "absolute" as const, width: 28, height: 28, borderColor: ink };
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: paper,
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            border: `2px solid ${line}`,
            padding: "56px 64px",
          }}
        >
          <div style={{ ...corner, top: -2, left: -2, borderTop: "3px solid", borderLeft: "3px solid" }} />
          <div style={{ ...corner, top: -2, right: -2, borderTop: "3px solid", borderRight: "3px solid" }} />
          <div style={{ ...corner, bottom: -2, left: -2, borderBottom: "3px solid", borderLeft: "3px solid" }} />
          <div style={{ ...corner, bottom: -2, right: -2, borderBottom: "3px solid", borderRight: "3px solid" }} />

          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, color: ink }}>{site.name}</div>

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", flexWrap: "wrap", fontSize: 76, lineHeight: 1.05, color: ink }}>
              <span style={{ background: highlight, padding: "0 10px", margin: "0 18px 0 -10px" }}>
                Past papers
              </span>
              <span>and notes, sorted</span>
            </div>
            <div style={{ display: "flex", fontSize: 30, color: inkSoft }}>
              Every question paper by year and every note by unit, for your course or class.
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
