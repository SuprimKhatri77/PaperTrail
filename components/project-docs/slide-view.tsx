import { ganttRows, ganttUnitNames } from "@/lib/project-docs/gantt";
import { plainText } from "@/lib/project-docs/markup";
import type { Gantt } from "@/lib/project-docs/model";
import {
  deckColors,
  ganttSizes,
  pointsSize,
  type Slide,
  type SlideTheme,
  slideDesign,
} from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import { EditableLines, EditableText } from "./slide-text";

/*
 * One slide, drawn at any size: every length is a share of the slide's width
 * (container query units), so the list's thumbnails, the big preview and the
 * printed 16:9 page are the same picture. Positions follow slideDesign, the
 * same numbers PowerPoint gets (lib/project-docs/slides-pptx.ts).
 */

/** What a figure's slide shows: a picture (a drawn diagram's SVG, or the report's image), a Gantt chart, or a note. */
export type SlideFigure =
  | { kind: "image"; url: string; width: number; height: number }
  | { kind: "gantt"; gantt: Gantt }
  | { kind: "missing"; message: string };

/** The slide is 1280 units wide (96 to the inch, as PowerPoint's 13.333in): `u(96)` is an inch. */
const u = (units: number) => `calc(var(--sd-u) * ${Number(units.toFixed(2))})`;
const inch = (inches: number) => u(inches * 96);
/** Points (type sizes) as units. */
const pt = (points: number) => u((points * 96) / 72);
const hex = (color: string) => `#${color}`;

const { left, textWidth, label, title, body, frame, tick } = slideDesign;

/** Typing on the slide: given only to the editor's big preview. */
export type SlideEdit = { onTitle: (title: string) => void; onPoints: (points: string[]) => void };

/** The deck's colours as the CSS variables the slide's rules read. */
function themeVars(theme?: SlideTheme) {
  const colors = deckColors(theme);
  return {
    "--sd-paper": hex(colors.paper),
    "--sd-ink": hex(colors.ink),
    "--sd-soft": hex(colors.soft),
    "--sd-muted": hex(colors.muted),
    "--sd-line": hex(colors.line),
    "--sd-mark": hex(colors.mark),
    "--sd-mark-ink": hex(colors.markInk),
    "--sd-bullet": hex(colors.bullet),
  } as React.CSSProperties;
}

export function SlideView({
  slide,
  number,
  total,
  project,
  figure,
  theme,
  edit,
  placeholders = false,
  className,
}: {
  slide: Slide;
  number: number;
  total: number;
  project: string;
  figure?: SlideFigure;
  theme?: SlideTheme;
  /** Makes the title and points editable on the slide (the editor's big preview only). */
  edit?: SlideEdit;
  /** In the editor: say where an empty title or empty points go (never printed). */
  placeholders?: boolean;
  className?: string;
}) {
  const counter = `${String(number).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  // The lines under the title and end slides' titles: editable, or plain.
  const lines = (as: "div", className: string, addLabel: string) =>
    edit ? (
      <EditableLines
        as={as}
        itemAs="p"
        className={className}
        points={slide.points}
        onPoints={edit.onPoints}
        itemLabel="Line"
        addLabel={addLabel}
        placeholder="A line"
      />
    ) : (
      <div className={className}>
        {slide.points.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </div>
    );
  return (
    <div className={cn("sd-frame", className)}>
      <div className="sd-slide" data-layout={slide.layout} style={themeVars(theme)}>
        <span aria-hidden className="sd-border">
          <span className="sd-tick sd-tick-tl" />
          <span className="sd-tick sd-tick-tr" />
          <span className="sd-tick sd-tick-bl" />
          <span className="sd-tick sd-tick-br" />
        </span>
        {slide.layout === "title" ? (
          <>
            <p className="sd-kicker">Project defense</p>
            <h2 className="sd-hero">
              {edit ? (
                <EditableText
                  as="span"
                  className="sd-mark"
                  value={slide.title}
                  onChange={edit.onTitle}
                  label="Slide title"
                  placeholder="Your project's title"
                />
              ) : (
                <span className="sd-mark">{slide.title || (placeholders ? "Your project's title" : "")}</span>
              )}
            </h2>
            {lines("div", "sd-lines", "Click to add a line")}
          </>
        ) : slide.layout === "end" ? (
          <>
            <h2 className="sd-end-title">
              {edit ? (
                <EditableText
                  as="span"
                  className="sd-mark"
                  value={slide.title}
                  onChange={edit.onTitle}
                  label="Slide title"
                  placeholder="Thank you"
                />
              ) : slide.title ? (
                <span className="sd-mark">{slide.title}</span>
              ) : null}
            </h2>
            {lines("div", "sd-end-lines", "Click to add a line")}
          </>
        ) : (
          <>
            <div className="sd-labels">
              <span className="sd-project">{project}</span>
              <span>{counter}</span>
            </div>
            {edit ? (
              <EditableText
                as="h2"
                className="sd-title"
                value={slide.title}
                onChange={edit.onTitle}
                label="Slide title"
                placeholder="A title for this slide"
              />
            ) : (
              <h2 className={cn("sd-title", !slide.title && "sd-empty")}>
                {slide.title || (placeholders ? "A title for this slide" : "")}
              </h2>
            )}
            <div className="sd-body">
              {slide.layout === "points" ? (
                edit ? (
                  <EditableLines
                    as="ul"
                    itemAs="li"
                    className="sd-points"
                    style={{ fontSize: pt(pointsSize(slide.points)) }}
                    points={slide.points}
                    onPoints={edit.onPoints}
                    itemLabel="Point"
                    addLabel="Click to add a point"
                  />
                ) : slide.points.length > 0 ? (
                  <ul className="sd-points" style={{ fontSize: pt(pointsSize(slide.points)) }}>
                    {slide.points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                ) : placeholders ? (
                  <p className="sd-note">Add points below: one a line.</p>
                ) : null
              ) : figure?.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- a blob or data URL made in the browser
                <img src={figure.url} alt={slide.title} className="sd-image" />
              ) : figure?.kind === "gantt" ? (
                <GanttTable gantt={figure.gantt} />
              ) : (
                <p className="sd-note">{figure?.message ?? "This figure is no longer in the report."}</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function GanttTable({ gantt }: { gantt: Gantt }) {
  const rows = ganttRows(gantt);
  const { rowH, size } = ganttSizes(rows.length);
  const periods = Array.from({ length: gantt.periods }, (_, index) => index + 1);
  return (
    <table className="sd-gantt" style={{ fontSize: pt(size) }}>
      <colgroup>
        <col style={{ width: "30%" }} />
        {periods.map((period) => (
          <col key={period} />
        ))}
      </colgroup>
      <thead>
        <tr style={{ height: inch(rowH) }}>
          <th>{ganttUnitNames[gantt.unit].plural}</th>
          {periods.map((period) => (
            <th key={period} className="sd-gantt-period">
              {period}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.task.id} style={{ height: inch(rowH) }}>
            <td className={cn("sd-gantt-name", row.step && "sd-gantt-step")}>{plainText(row.task.name)}</td>
            {periods.map((period) => (
              <td
                key={period}
                style={period >= row.start && period <= row.end ? { background: hex(row.fill) } : undefined}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The slides' rules: rendered once by the slides page (and again with the printed copy). */
export const slideCss = `
.sd-frame { container-type: inline-size; aspect-ratio: 16 / 9; width: 100%; }
.sd-slide {
  --sd-u: calc(100cqw / 1280);
  position: relative; width: 100%; height: 100%; overflow: hidden; line-height: 1.2; text-align: left;
  background: var(--sd-paper); color: var(--sd-ink);
  font-family: var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.sd-slide p, .sd-slide h2, .sd-slide ul { margin: 0; }
.sd-border { position: absolute; inset: ${inch(frame)}; border: max(1px, ${u(1)}) solid var(--sd-line); }
.sd-tick { position: absolute; width: ${inch(tick)}; height: ${inch(tick)}; border-color: var(--sd-ink); border-style: solid; border-width: 0; }
.sd-tick-tl { top: ${inch(-tick / 2)}; left: ${inch(-tick / 2)}; border-top-width: max(1px, ${u(1.3)}); border-left-width: max(1px, ${u(1.3)}); }
.sd-tick-tr { top: ${inch(-tick / 2)}; right: ${inch(-tick / 2)}; border-top-width: max(1px, ${u(1.3)}); border-right-width: max(1px, ${u(1.3)}); }
.sd-tick-bl { bottom: ${inch(-tick / 2)}; left: ${inch(-tick / 2)}; border-bottom-width: max(1px, ${u(1.3)}); border-left-width: max(1px, ${u(1.3)}); }
.sd-tick-br { bottom: ${inch(-tick / 2)}; right: ${inch(-tick / 2)}; border-bottom-width: max(1px, ${u(1.3)}); border-right-width: max(1px, ${u(1.3)}); }
.sd-labels {
  position: absolute; left: ${inch(left)}; top: ${inch(label.y)}; width: ${inch(textWidth)}; height: ${inch(label.h)};
  display: flex; align-items: center; justify-content: space-between; gap: ${inch(0.3)};
  font-family: var(--font-plex-mono), ui-monospace, monospace; font-size: ${pt(label.size)}; color: var(--sd-muted);
}
.sd-project { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-title {
  position: absolute; left: ${inch(left)}; top: ${inch(title.y)}; width: ${inch(textWidth)}; height: ${inch(title.h)};
  display: flex; align-items: flex-end; overflow: hidden;
  font-size: ${pt(title.size)}; font-weight: 600; line-height: 1.1; letter-spacing: -0.01em;
}
.sd-title.sd-empty, .sd-note { color: var(--sd-muted); font-weight: 400; }
.sd-body { position: absolute; left: ${inch(left)}; top: ${inch(body.y)}; width: ${inch(textWidth)}; height: ${inch(body.h)}; overflow: hidden; }
.sd-points { list-style: none; padding: 0; color: var(--sd-soft); line-height: 1.15; }
.sd-points li { position: relative; padding-left: 1.1em; margin-bottom: 0.55em; overflow-wrap: anywhere; }
.sd-points li::before { content: ""; position: absolute; left: 0; top: 0.42em; width: 0.34em; height: 0.34em; background: var(--sd-bullet); }
.sd-note { display: flex; height: 100%; align-items: center; justify-content: center; text-align: center; font-size: ${pt(16)}; }
.sd-image { display: block; width: 100%; height: 100%; object-fit: contain; }
.sd-gantt { width: 100%; table-layout: fixed; border-collapse: collapse; color: var(--sd-ink); }
.sd-gantt th, .sd-gantt td { border: max(1px, ${u(0.67)}) solid var(--sd-line); padding: 0 ${inch(0.03)}; }
.sd-gantt th { font-weight: 700; text-align: left; }
.sd-gantt .sd-gantt-period { text-align: center; }
.sd-gantt .sd-gantt-name { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sd-gantt .sd-gantt-step { font-weight: 400; padding-left: 1.6em; }
.sd-kicker { position: absolute; left: ${inch(left)}; top: ${inch(1.7)}; font-family: var(--font-plex-mono), ui-monospace, monospace; font-size: ${pt(12)}; color: var(--sd-muted); }
.sd-hero {
  position: absolute; left: ${inch(left)}; top: ${inch(2.15)}; width: ${inch(textWidth)}; max-height: ${inch(1.9)}; overflow: hidden;
  font-size: ${pt(40)}; font-weight: 700; line-height: 1.15; letter-spacing: -0.015em;
}
.sd-mark { background: linear-gradient(transparent 18%, var(--sd-mark) 18%, var(--sd-mark) 92%, transparent 92%); -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: 0 0.08em; color: var(--sd-mark-ink); }
.sd-lines { position: absolute; left: ${inch(left)}; top: ${inch(4.3)}; width: ${inch(textWidth)}; font-size: ${pt(16)}; line-height: 1.35; color: var(--sd-soft); }
.sd-end-title {
  position: absolute; left: ${inch(left)}; top: ${inch(2.4)}; width: ${inch(textWidth)}; height: ${inch(1.4)};
  display: flex; align-items: flex-end; justify-content: center; text-align: center;
  font-size: ${pt(54)}; font-weight: 700; line-height: 1.05; letter-spacing: -0.02em;
}
.sd-end-lines { position: absolute; left: ${inch(left)}; top: ${inch(4.0)}; width: ${inch(textWidth)}; text-align: center; font-size: ${pt(20)}; color: var(--sd-muted); }
.sd-edit { outline: none; cursor: text; }
.sd-edit:hover { box-shadow: 0 0 0 max(1px, ${u(1)}) var(--sd-line); }
.sd-edit:focus { box-shadow: 0 0 0 max(1px, ${u(1.5)}) var(--sd-muted); }
.sd-edit:not(li):empty::before { content: attr(data-placeholder); color: var(--sd-muted); font-weight: 400; }
.sd-mark.sd-edit:empty { display: inline-block; min-width: 4em; }
.sd-mark.sd-edit:empty::before { color: var(--sd-mark-ink); opacity: 0.55; }
.sd-points li.sd-edit:empty { min-height: 1.15em; }
.sd-add { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; text-align: inherit; font: inherit; color: var(--sd-muted); }
.sd-add:hover { color: var(--sd-ink); }
.sd-body > .sd-add { height: 100%; text-align: center; font-size: ${pt(16)}; }
`;

/**
 * Printing: only the copy of the slides put under <body> while printing (see
 * the slides page), each on a 16:9 page of PowerPoint's size. Rendered only
 * while printing, so its page size never reaches another page's print (Next
 * keeps a page visited before mounted, hidden).
 */
export const slidePrintCss = `
#sd-print-host { display: none; }
@media print {
  @page { size: ${slideDesign.width}in ${slideDesign.height}in; margin: 0; }
  html.sd-printing body > *:not(#sd-print-host) { display: none !important; }
  html.sd-printing, html.sd-printing body { height: auto !important; overflow: visible !important; background: #fff !important; }
  html.sd-printing #sd-print-host { display: block; }
  #sd-print-host .sd-frame { width: ${slideDesign.width}in; height: ${slideDesign.height}in; aspect-ratio: auto; break-after: page; }
  #sd-print-host .sd-frame:last-child { break-after: auto; }
}
`;
