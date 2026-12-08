import { ImageResponse } from "next/og";

import { site } from "@/lib/site";

export const alt = `${site.name}: past papers and notes, sorted`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const background = "#09090b";
const raised = "#111113";
const ink = "#fafafa";
const inkMuted = "#a1a1aa";
const line = "#27272a";
const accent = "#60a5fa";

const rows = [
  ["2024", "Fall · Regular", "PDF"],
  ["2023", "Spring · Back", "PDF"],
  ["2023", "Fall · Regular", "PDF"],
];

/** Site-wide share card: the dark app look with a sample papers table. */
export default function Image() {
  return new ImageResponse(
    (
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
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}>
          <div style={{ width: 14, height: 14, borderRadius: 4, background: accent }} />
          {site.name}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 68, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05 }}>
            Past papers and notes, sorted
          </div>
          <div style={{ display: "flex", fontSize: 28, color: inkMuted }}>
            Every question paper by year and every note by unit, for your course or class.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            border: `1px solid ${line}`,
            borderRadius: 10,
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
      </div>
    ),
    size,
  );
}
