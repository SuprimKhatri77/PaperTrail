import { ganttRows, ganttUnitNames } from "@/lib/project-docs/gantt";
import { plainText } from "@/lib/project-docs/markup";
import type { Gantt } from "@/lib/project-docs/model";
import {
  columnPointsSize,
  columnsOf,
  creditShown,
  filledSlide,
  ganttSizes,
  hasPeople,
  hasTitleBox,
  imageOf,
  numericColumn,
  kickerOf,
  lookOf,
  peopleSize,
  pictureBoxes,
  pictureBoxesFor,
  picturePointsSize,
  pointsShareOf,
  pointsSize,
  pointStyleOf,
  quoteSize,
  type Slide,
  slideColors,
  type SlideLayout,
  type SlidePatch,
  type SlideTheme,
  slideDesign,
  splitBlockHeight,
  splitCover,
  statSize,
  tableOf,
  tableSizes,
  timelineOf,
  timelineSizes,
} from "@/lib/project-docs/slides";
import { cn } from "@/lib/utils";
import { type PictureControls, PictureActions, PictureOnSlide, SplitHandle } from "./slide-picture";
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

const {
  left,
  textWidth,
  label,
  title,
  body,
  frame,
  tick,
  cover,
  section,
  columns,
  stat,
  quote,
  photo,
  credit,
  timeline,
} = slideDesign;

/** Typing on the slide: given only to the editor's big preview. */
export type SlideEdit = (patch: SlidePatch) => void;

/** The slide's colours and type as the CSS variables the slide's rules read. */
function themeVars(theme: SlideTheme | undefined, layout: SlideLayout) {
  const colors = slideColors(theme, layout);
  const look = lookOf(theme);
  return {
    "--sd-paper": hex(colors.paper),
    "--sd-ink": hex(colors.ink),
    "--sd-soft": hex(colors.soft),
    "--sd-muted": hex(colors.muted),
    "--sd-line": hex(colors.line),
    "--sd-mark": hex(colors.mark),
    "--sd-mark-ink": hex(colors.markInk),
    "--sd-bullet": hex(colors.bullet),
    "--sd-strip": hex(colors.strip),
    "--sd-strip-ink": hex(colors.stripInk),
    "--sd-head": look.heading.web,
    "--sd-body": look.body.web,
    "--sd-label": look.label.web,
  } as React.CSSProperties;
}

/** The style's frame: crop marks, rules, a band across the top or a bar down the side, a strip, a dashed line, a title's rule, or none. */
function Frame({ theme, layout }: { theme?: SlideTheme; layout: SlideLayout }) {
  const look = lookOf(theme);
  // The picture covers the whole slide, so there's no frame to show.
  if (layout === "photo") return null;
  if (look.frame === "crop") {
    return (
      <span aria-hidden className="sd-border">
        <span className="sd-tick sd-tick-tl" />
        <span className="sd-tick sd-tick-tr" />
        <span className="sd-tick sd-tick-bl" />
        <span className="sd-tick sd-tick-br" />
      </span>
    );
  }
  if (look.frame === "rules") {
    return (
      <>
        {layout === "title" || layout === "end" ? null : <span aria-hidden className="sd-rule sd-rule-top" />}
        <span aria-hidden className="sd-rule sd-rule-foot" />
      </>
    );
  }
  if (look.frame === "none") return null;
  if (look.frame === "dashed") return <span aria-hidden className="sd-dashed" />;
  if (look.frame === "header") {
    return (
      <>
        <span aria-hidden className="sd-header" />
        {hasTitleBox(layout) ? <span aria-hidden className="sd-title-rule" /> : null}
      </>
    );
  }
  if (look.frame === "underline") {
    return (
      <>
        {splitCover(look, layout) ? (
          <span aria-hidden className="sd-block" style={{ height: inch(splitBlockHeight(layout)) }} />
        ) : null}
        {hasTitleBox(layout) ? <span aria-hidden className="sd-title-rule" /> : null}
      </>
    );
  }
  // A filled slide is all accent already.
  if (filledSlide(look, layout)) return null;
  return <span aria-hidden className={look.frame === "band" ? "sd-band" : "sd-bar"} />;
}

/** Lines of text: editable on the editor's big preview, else plain. */
function Lines({
  lines,
  onLines,
  className,
  style,
  itemLabel = "Line",
  addLabel = "Click to add a line",
  placeholder = "A line",
  list = false,
}: {
  lines: string[];
  onLines?: (lines: string[]) => void;
  className: string;
  style?: React.CSSProperties;
  itemLabel?: string;
  addLabel?: string;
  placeholder?: string;
  /** Bulleted points (a list) rather than lines. */
  list?: boolean;
}) {
  if (onLines) {
    return (
      <EditableLines
        as={list ? "ul" : "div"}
        itemAs={list ? "li" : "p"}
        className={className}
        style={style}
        points={lines}
        onPoints={onLines}
        itemLabel={itemLabel}
        addLabel={addLabel}
        placeholder={placeholder}
      />
    );
  }
  if (list) {
    return (
      <ul className={className} style={style}>
        {lines.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className={className} style={style}>
      {lines.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </div>
  );
}

/** A line of text: editable on the editor's big preview, else plain (or the placeholder, in the editor). */
function Text({
  as,
  value,
  onChange,
  className,
  label: name,
  placeholder,
  placeholders,
}: {
  as: "span" | "h2" | "p";
  value: string;
  onChange?: (value: string) => void;
  className: string;
  label: string;
  placeholder: string;
  placeholders: boolean;
}) {
  if (onChange) {
    return (
      <EditableText
        as={as}
        className={className}
        value={value}
        onChange={onChange}
        label={name}
        placeholder={placeholder}
      />
    );
  }
  const Tag = as;
  return <Tag className={cn(className, !value && "sd-empty")}>{value || (placeholders ? placeholder : "")}</Tag>;
}

export function SlideView({
  slide,
  number,
  total,
  project,
  defaultKicker = "Project defense",
  figure,
  theme,
  edit,
  picture,
  placeholders = false,
  className,
}: {
  slide: Slide;
  number: number;
  total: number;
  project: string;
  /** What a title slide says above its title when it has no line of its own. */
  defaultKicker?: string;
  figure?: SlideFigure;
  theme?: SlideTheme;
  /** Makes the slide's text editable on the slide (the editor's big preview only). */
  edit?: SlideEdit;
  /** The picture's controls on the slide (the editor's big preview of a picture slide only). */
  picture?: PictureControls;
  /** In the editor: say where empty text goes (never printed). */
  placeholders?: boolean;
  className?: string;
}) {
  const counter = `${String(number).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  const credited = creditShown(slide);
  const onTitle = edit ? (value: string) => edit({ title: value }) : undefined;
  const onPoints = edit ? (points: string[]) => edit({ points }) : undefined;
  const head = (
    <>
      <div className="sd-labels">
        <span className="sd-project">{project}</span>
        <span>{counter}</span>
      </div>
      <Text
        as="h2"
        className="sd-title"
        value={slide.title}
        onChange={onTitle}
        label="Slide title"
        placeholder="A title for this slide"
        placeholders={placeholders}
      />
    </>
  );
  return (
    <div className={cn("sd-frame group/slide", className)}>
      <div
        className="sd-slide"
        data-layout={slide.layout}
        data-style={theme?.style ?? "paper"}
        data-points={pointStyleOf(slide, theme)}
        data-highlight={slideColors(theme, slide.layout).highlight ? undefined : "off"}
        data-head={lookOf(theme).heading.bold ? undefined : "regular"}
        data-labels={lookOf(theme).label.upper ? "upper" : undefined}
        style={themeVars(theme, slide.layout)}
      >
        <Frame theme={theme} layout={slide.layout} />
        {slide.layout === "title" ? (
          <TitleSlide slide={slide} defaultKicker={defaultKicker} edit={edit} placeholders={placeholders} />
        ) : slide.layout === "end" ? (
          <>
            <h2 className="sd-end-title">
              <Text
                as="span"
                className="sd-mark"
                value={slide.title}
                onChange={onTitle}
                label="Slide title"
                placeholder="Thank you"
                placeholders={false}
              />
            </h2>
            <Lines className="sd-end-lines" lines={slide.points} onLines={onPoints} />
          </>
        ) : slide.layout === "section" ? (
          <>
            <div className="sd-labels">
              <span className="sd-project">{project}</span>
              <span>{counter}</span>
            </div>
            <span aria-hidden className="sd-section-bar" />
            <Text
              as="h2"
              className="sd-section-title"
              value={slide.title}
              onChange={onTitle}
              label="Section name"
              placeholder="The section's name"
              placeholders={placeholders}
            />
            <Lines className="sd-section-lines" lines={slide.points} onLines={onPoints} />
          </>
        ) : slide.layout === "quote" ? (
          <>
            <div className="sd-labels">
              <span className="sd-project">{project}</span>
              <span>{counter}</span>
            </div>
            <span aria-hidden className="sd-quote-mark">
              &ldquo;
            </span>
            <div className="sd-quote" style={{ fontSize: pt(quoteSize(slide.title)) }}>
              <Text
                as="p"
                className="sd-quote-text"
                value={slide.title}
                onChange={onTitle}
                label="Quote"
                placeholder="The words you quote"
                placeholders={placeholders}
              />
            </div>
            <Lines
              className="sd-quote-by"
              lines={slide.points}
              onLines={onPoints}
              itemLabel="Who said it"
              addLabel="Click to say who said it"
              placeholder="Who said it"
            />
          </>
        ) : slide.layout === "photo" ? (
          <>
            <div className="sd-photo">
              <Picture slide={slide} figure={figure} placeholders={placeholders} controls={picture} cover />
            </div>
            <div className="sd-photo-band">
              <Text
                as="h2"
                className={cn("sd-photo-title", credited && "sd-photo-credited")}
                value={slide.title}
                onChange={onTitle}
                label="Slide title"
                placeholder="A title for this slide"
                placeholders={placeholders}
              />
              {credited ? <p className="sd-credit sd-photo-credit">{slide.image?.credit}</p> : null}
            </div>
          </>
        ) : (
          <>
            {head}
            <div className="sd-body">
              {slide.layout === "picture" ? (
                <>
                  {/* The points keep to their side, even empty: a list's "Click to add a point" fills its box. */}
                  <div className="sd-picture-points" style={splitStyles(slide).points}>
                    <Lines
                      list
                      className="sd-points"
                      style={{ fontSize: pt(picturePointsSize(slide)) }}
                      lines={slide.points}
                      onLines={onPoints}
                      itemLabel="Point"
                      addLabel="Click to add a point"
                    />
                  </div>
                  <div
                    className={cn("sd-picture-box", credited && "sd-picture-credited")}
                    style={splitStyles(slide).picture}
                  >
                    <Picture
                      slide={slide}
                      figure={figure}
                      placeholders={placeholders}
                      controls={picture}
                      resize={
                        edit
                          ? { share: pointsShareOf(slide), onShare: (pointsShare) => edit({ pointsShare }) }
                          : undefined
                      }
                    />
                    {credited ? <p className="sd-credit">{slide.image?.credit}</p> : null}
                  </div>
                  {edit ? (
                    <SplitHandle share={pointsShareOf(slide)} onShare={(pointsShare) => edit({ pointsShare })} />
                  ) : null}
                </>
              ) : slide.layout === "points" ? (
                slide.points.length > 0 || edit ? (
                  <Lines
                    list
                    className="sd-points"
                    style={{ fontSize: pt(pointsSize(slide.points)) }}
                    lines={slide.points}
                    onLines={onPoints}
                    itemLabel="Point"
                    addLabel="Click to add a point"
                  />
                ) : placeholders ? (
                  <p className="sd-note">Add points below: one a line.</p>
                ) : null
              ) : slide.layout === "columns" ? (
                <Columns slide={slide} edit={edit} placeholders={placeholders} />
              ) : slide.layout === "stat" ? (
                <>
                  <p className="sd-stat" style={{ fontSize: pt(statSize(slide.value ?? "")) }}>
                    <Text
                      as="span"
                      className="sd-mark"
                      value={slide.value ?? ""}
                      onChange={edit ? (value) => edit({ value }) : undefined}
                      label="The number"
                      placeholder="68%"
                      placeholders={placeholders}
                    />
                  </p>
                  <Lines className="sd-stat-lines" lines={slide.points} onLines={onPoints} />
                </>
              ) : slide.layout === "table" ? (
                <TableSlide slide={slide} placeholders={placeholders} />
              ) : slide.layout === "timeline" ? (
                <TimelineSlide slide={slide} placeholders={placeholders} />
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

/**
 * A picture slide's student-dragged split: the points' width and the picture's place and width, over the CSS's
 * default split (none when the slide keeps the design's).
 */
function splitStyles(slide: Slide): { points?: React.CSSProperties; picture?: React.CSSProperties } {
  if (slide.pointsShare === undefined) return {};
  const boxes = pictureBoxesFor(pointsShareOf(slide));
  return {
    points: { width: inch(boxes.points.w) },
    picture: { left: inch(boxes.image.x - slideDesign.left), width: inch(boxes.image.w) },
  };
}

/**
 * A picture slide's picture: the image (fitted, or covering the slide), else an empty box that says what goes there
 * (what the student said it shows, or, in the editor, how to add one). On the editor's big preview, `controls` put
 * choosing, searching and removing the picture on the picture itself.
 */
function Picture({
  slide,
  figure,
  placeholders,
  controls,
  resize,
  cover = false,
}: {
  slide: Slide;
  figure?: SlideFigure;
  placeholders: boolean;
  controls?: PictureControls;
  /** Picture and text's split, for the picture's corner handles. */
  resize?: { share: number; onShare: (share: number) => void };
  cover?: boolean;
}) {
  const { alt } = imageOf(slide);
  if (figure?.kind === "image") {
    const image = (
      // eslint-disable-next-line @next/next/no-img-element -- a blob URL made in the browser
      <img src={figure.url} alt={alt || slide.title} className={cn("sd-image", cover && "sd-image-cover")} />
    );
    if (!controls) return image;
    return (
      <PictureOnSlide
        src={figure.url}
        alt={alt || slide.title}
        cover={cover}
        onRemove={controls.onRemove}
        resize={resize}
      >
        <PictureActions controls={controls} filled />
      </PictureOnSlide>
    );
  }
  if (controls) {
    return (
      <div className="sd-picture-empty relative">
        <PictureActions controls={controls} filled={false} described={alt.trim()} />
      </div>
    );
  }
  const text = alt.trim() ? `[image: ${alt.trim()}]` : placeholders ? "Paste, drop or choose a picture" : "";
  return (
    <div className="sd-picture-empty">
      <span>{text}</span>
    </div>
  );
}

/** The title slide: the line above the title, the title on the highlight, the lines under it, Presented by / to. */
function TitleSlide({
  slide,
  defaultKicker,
  edit,
  placeholders,
}: {
  slide: Slide;
  defaultKicker: string;
  edit?: SlideEdit;
  placeholders: boolean;
}) {
  // While editing, the row shows empty on a title slide that has one (a presentation's), not on a defense deck's,
  // whose lines under the title already say who presents and would be cut to make room.
  const people = hasPeople(slide) || (Boolean(edit) && slide.by !== undefined);
  const by = slide.by ?? [];
  const to = slide.to ?? [];
  return (
    <>
      <Text
        as="p"
        className="sd-kicker"
        value={edit ? (slide.kicker ?? "") : kickerOf(slide, defaultKicker)}
        onChange={edit ? (kicker) => edit({ kicker }) : undefined}
        label="Above the title"
        placeholder={defaultKicker || "The course or the event"}
        placeholders={placeholders}
      />
      <h2 className="sd-hero">
        <Text
          as="span"
          className="sd-mark"
          value={slide.title}
          onChange={edit ? (value) => edit({ title: value }) : undefined}
          label="Slide title"
          placeholder="Your presentation's title"
          placeholders={placeholders}
        />
      </h2>
      <Lines
        className={cn("sd-lines", people && "sd-lines-short")}
        lines={slide.points}
        onLines={edit ? (points) => edit({ points }) : undefined}
      />
      {people ? (
        <div className="sd-people">
          {(
            [
              ["Presented by", by, "by"],
              ["Presented to", to, "to"],
            ] as const
          ).map(([heading, names, field]) =>
            names.length > 0 || edit ? (
              <div key={field} className="sd-people-group">
                <p className="sd-people-label">{heading}</p>
                <Lines
                  className="sd-people-names"
                  style={{ fontSize: pt(peopleSize(names.length)) }}
                  lines={names}
                  onLines={edit ? (lines) => edit({ [field]: lines }) : undefined}
                  itemLabel={heading}
                  addLabel="Click to add a name"
                  placeholder="A name"
                />
              </div>
            ) : (
              <div key={field} />
            ),
          )}
        </div>
      ) : null}
    </>
  );
}

/** A two-column slide's columns: a heading, a rule and points each. */
function Columns({ slide, edit, placeholders }: { slide: Slide; edit?: SlideEdit; placeholders: boolean }) {
  const both = columnsOf(slide);
  const size = columnPointsSize([...both[0].points, ...both[1].points]);
  const set = (at: 0 | 1, change: Partial<(typeof both)[0]>) => {
    if (!edit) return;
    const next = columnsOf(slide);
    next[at] = { ...next[at], ...change };
    edit({ columns: next });
  };
  return (
    <div className="sd-columns">
      {both.map((column, at) => (
        <div key={at} className="sd-column">
          <Text
            as="p"
            className="sd-column-head"
            value={column.title}
            onChange={edit ? (value) => set(at as 0 | 1, { title: value }) : undefined}
            label={at === 0 ? "Left heading" : "Right heading"}
            placeholder={at === 0 ? "Before" : "After"}
            placeholders={placeholders}
          />
          <span aria-hidden className="sd-column-rule" />
          <Lines
            list
            className="sd-points sd-column-points"
            style={{ fontSize: pt(size) }}
            lines={column.points}
            onLines={edit ? (points) => set(at as 0 | 1, { points }) : undefined}
            itemLabel="Point"
            addLabel="Click to add a point"
          />
        </div>
      ))}
    </div>
  );
}

/*
 * A table's rows and a timeline's steps are lines in the slide's points, so they are written in the form ("Rows",
 * "Steps"), not on the slide: typing "|"-split cells into a cell-sized box on the slide would be clumsier than the
 * form's one box. The slide only shows them.
 */

/** A table slide's table: the header on an accent rule, hairlines between the rows, a column of numbers on the right. */
function TableSlide({ slide, placeholders }: { slide: Slide; placeholders: boolean }) {
  const { head, rows, columns } = tableOf(slide.points);
  if (columns === 0)
    return placeholders ? <p className="sd-note">Add rows below: one a line, cells split with |.</p> : null;
  const { rowH, size } = tableSizes(rows.length + 1);
  const numeric = head.map((_, at) => numericColumn({ rows }, at));
  return (
    <table className="sd-table" style={{ fontSize: pt(size) }}>
      <thead>
        <tr style={{ height: inch(rowH) }}>
          {head.map((cell, at) => (
            <th key={at} scope="col" className={cn(numeric[at] && "sd-num")}>
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} style={{ height: inch(rowH) }}>
            {row.map((cell, at) => (
              <td key={at} className={cn(numeric[at] && "sd-num")}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A timeline slide: a line across the slide, a dot on it for each step, the "when" above the dot and the "what" below. */
function TimelineSlide({ slide, placeholders }: { slide: Slide; placeholders: boolean }) {
  const steps = timelineOf(slide.points);
  if (steps.length === 0)
    return placeholders ? <p className="sd-note">Add steps below: one a line, when | what.</p> : null;
  const { what, when } = timelineSizes(steps.length);
  return (
    <>
      <span aria-hidden className="sd-timeline-line" />
      <ol className="sd-timeline" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step, index) => (
          <li key={index}>
            <span className="sd-timeline-when" style={{ fontSize: pt(when) }}>
              {step.when}
            </span>
            <span aria-hidden className="sd-timeline-dot" />
            <span className="sd-timeline-what" style={{ fontSize: pt(what) }}>
              {step.what}
            </span>
          </li>
        ))}
      </ol>
    </>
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
  font-family: var(--sd-body);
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
  font-family: var(--sd-label); font-size: ${pt(label.size)}; color: var(--sd-muted);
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
.sd-image.sd-image-cover { object-fit: cover; }
.sd-picture-points { position: absolute; left: 0; top: 0; width: ${inch(pictureBoxes.points.w)}; height: 100%; overflow: hidden; }
.sd-picture-box { position: absolute; left: ${inch(pictureBoxes.image.x - left)}; top: 0; width: ${inch(pictureBoxes.image.w)}; height: 100%; }
.sd-picture-empty { box-sizing: border-box; display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; padding: ${inch(0.3)}; overflow: hidden; border: max(1px, ${u(1)}) dashed var(--sd-line); text-align: center; font-size: ${pt(16)}; color: var(--sd-muted); overflow-wrap: anywhere; }
.sd-credit { position: absolute; right: 0; bottom: 0; box-sizing: border-box; width: 100%; height: ${inch(credit.h)}; overflow: hidden; display: flex; align-items: center; justify-content: flex-end; white-space: nowrap; text-overflow: ellipsis; text-align: right; font-size: ${pt(credit.size)}; color: var(--sd-muted); }
.sd-picture-credited { padding-bottom: ${inch(credit.h)}; }
.sd-photo-credited { max-width: calc(100% - ${inch(credit.bandWidth)}); }
.sd-photo-credit { right: ${inch(left)}; bottom: ${inch(0.12)}; width: ${inch(credit.bandWidth)}; }
.sd-photo { position: absolute; left: 0; top: 0; width: 100%; height: calc(100% - ${inch(photo.band.h)}); }
.sd-photo-band { position: absolute; left: 0; bottom: 0; box-sizing: border-box; display: flex; align-items: center; width: 100%; height: ${inch(photo.band.h)}; padding: 0 ${inch(left)}; background: var(--sd-paper); border-top: max(1px, ${u(1)}) solid var(--sd-line); }
.sd-photo-title { max-height: 100%; overflow: hidden; font-size: ${pt(photo.size)}; font-weight: 600; line-height: 1.1; letter-spacing: -0.01em; color: var(--sd-ink); }
.sd-photo-title.sd-empty { color: var(--sd-muted); font-weight: 400; }
.sd-gantt { width: 100%; table-layout: fixed; border-collapse: collapse; color: var(--sd-ink); }
.sd-gantt th, .sd-gantt td { border: max(1px, ${u(0.67)}) solid var(--sd-line); padding: 0 ${inch(0.03)}; }
.sd-gantt th { font-weight: 700; text-align: left; }
.sd-gantt .sd-gantt-period { text-align: center; }
.sd-gantt .sd-gantt-name { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sd-gantt .sd-gantt-step { font-weight: 400; padding-left: 1.6em; }
.sd-table { width: 100%; table-layout: fixed; border-collapse: collapse; line-height: 1.15; color: var(--sd-soft); }
.sd-table th, .sd-table td { padding: 0 ${inch(slideDesign.table.pad)} 0 0; text-align: left; vertical-align: middle; border-bottom: max(1px, ${u(0.67)}) solid var(--sd-line); overflow-wrap: anywhere; }
.sd-table th { font-family: var(--sd-head); font-weight: 700; color: var(--sd-ink); border-bottom: max(1px, ${u(2)}) solid var(--sd-bullet); }
.sd-slide[data-head="regular"] .sd-table th { font-weight: 400; }
.sd-table .sd-num { text-align: right; }
.sd-timeline-line { position: absolute; left: 0; top: ${inch(timeline.line.y - body.y)}; width: 100%; height: max(1px, ${u(2)}); margin-top: max(-1px, ${u(-1)}); background: var(--sd-bullet); }
.sd-timeline { position: absolute; inset: 0; display: grid; margin: 0; padding: 0; list-style: none; }
.sd-timeline li { position: relative; min-width: 0; }
.sd-timeline-when, .sd-timeline-what { position: absolute; left: ${inch(timeline.gap)}; right: ${inch(timeline.gap)}; display: block; overflow: hidden; text-align: center; overflow-wrap: anywhere; }
.sd-timeline-when { top: ${inch(timeline.when.y - body.y)}; height: ${inch(timeline.when.h)}; display: flex; align-items: flex-end; justify-content: center; font-family: var(--sd-label); color: var(--sd-muted); }
.sd-timeline-what { top: ${inch(timeline.what.y - body.y)}; height: ${inch(timeline.what.h)}; line-height: 1.25; color: var(--sd-soft); }
.sd-timeline-dot { position: absolute; left: 50%; top: ${inch(timeline.line.y - body.y - timeline.dot / 2)}; width: ${inch(timeline.dot)}; height: ${inch(timeline.dot)}; margin-left: ${inch(-timeline.dot / 2)}; border-radius: 50%; background: var(--sd-bullet); box-shadow: 0 0 0 ${inch(timeline.ring)} var(--sd-paper); }
.sd-kicker { position: absolute; left: ${inch(left)}; top: ${inch(cover.kicker.y)}; width: ${inch(textWidth)}; height: ${inch(cover.kicker.h)}; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-family: var(--sd-label); font-size: ${pt(cover.kicker.size)}; color: var(--sd-muted); }
.sd-hero {
  position: absolute; left: ${inch(left)}; top: ${inch(cover.hero.y)}; width: ${inch(textWidth)}; max-height: ${inch(cover.hero.h)}; overflow: hidden;
  font-size: ${pt(cover.hero.size)}; font-weight: 700; line-height: 1.15; letter-spacing: -0.015em;
}
.sd-mark { background: linear-gradient(transparent 18%, var(--sd-mark) 18%, var(--sd-mark) 92%, transparent 92%); -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: 0 0.08em; color: var(--sd-mark-ink); }
.sd-lines { position: absolute; left: ${inch(left)}; top: ${inch(cover.lines.y)}; width: ${inch(textWidth)}; max-height: ${inch(cover.lines.h)}; overflow: hidden; font-size: ${pt(cover.lines.size)}; line-height: 1.35; color: var(--sd-soft); }
.sd-end-title {
  position: absolute; left: ${inch(left)}; top: ${inch(slideDesign.end.title.y)}; width: ${inch(textWidth)}; height: ${inch(slideDesign.end.title.h)};
  display: flex; align-items: flex-end; justify-content: center; text-align: center;
  font-size: ${pt(54)}; font-weight: 700; line-height: 1.05; letter-spacing: -0.02em;
}
.sd-end-lines { position: absolute; left: ${inch(left)}; top: ${inch(4.0)}; width: ${inch(textWidth)}; text-align: center; font-size: ${pt(20)}; color: var(--sd-muted); }
.sd-lines.sd-lines-short { max-height: ${inch(cover.lines.short)}; overflow: hidden; }
.sd-people { position: absolute; left: ${inch(left)}; top: ${inch(cover.people.y)}; width: ${inch(textWidth)}; display: grid; grid-template-columns: 1fr 1fr; gap: ${inch(0.6)}; }
.sd-people-label { font-family: var(--sd-label); font-size: ${pt(cover.people.labelSize)}; color: var(--sd-muted); height: ${inch(cover.people.labelH)}; display: flex; align-items: center; }
.sd-people-names { margin-top: ${inch(cover.people.gap)}; max-height: ${inch(cover.people.h)}; overflow: hidden; line-height: 1.3; color: var(--sd-ink); }
.sd-section-bar { position: absolute; left: ${inch(left)}; top: ${inch(section.bar.y)}; width: ${inch(section.bar.w)}; height: ${inch(section.bar.h)}; background: var(--sd-bullet); }
.sd-section-title {
  position: absolute; left: ${inch(left)}; top: ${inch(section.title.y)}; width: ${inch(textWidth)}; max-height: ${inch(section.title.h)}; overflow: hidden;
  font-size: ${pt(section.title.size)}; font-weight: 700; line-height: 1.1; letter-spacing: -0.015em;
}
.sd-section-lines { position: absolute; left: ${inch(left)}; top: ${inch(section.lines.y)}; width: ${inch(textWidth)}; max-height: ${inch(section.lines.h)}; overflow: hidden; font-size: ${pt(section.lines.size)}; line-height: 1.3; color: var(--sd-soft); }
.sd-columns { display: grid; grid-template-columns: 1fr 1fr; gap: ${inch(columns.gap)}; height: 100%; }
.sd-column { position: relative; min-width: 0; height: 100%; }
.sd-column-head { height: ${inch(columns.head.h)}; display: flex; align-items: flex-end; overflow: hidden; font-size: ${pt(columns.head.size)}; font-weight: 600; line-height: 1.1; }
.sd-column-rule { position: absolute; left: 0; right: 0; top: ${inch(columns.rule)}; height: max(1px, ${u(2)}); background: var(--sd-bullet); }
.sd-column-points { position: absolute; left: 0; right: 0; top: ${inch(columns.points)}; bottom: 0; overflow: hidden; }
.sd-stat { position: absolute; left: 0; top: ${inch(stat.value.y - body.y)}; width: 100%; height: ${inch(stat.value.h)}; display: flex; align-items: center; font-weight: 700; line-height: 1; letter-spacing: -0.03em; white-space: nowrap; overflow: hidden; }
.sd-stat-lines { position: absolute; left: 0; top: ${inch(stat.lines.y - body.y)}; width: 100%; max-height: ${inch(stat.lines.h)}; overflow: hidden; font-size: ${pt(stat.lines.size)}; line-height: 1.3; color: var(--sd-soft); }
.sd-quote-mark { position: absolute; left: ${inch(left - 0.08)}; top: ${inch(quote.mark.y)}; height: ${inch(quote.mark.h)}; font-family: Georgia, "Times New Roman", serif; font-size: ${pt(quote.mark.size)}; line-height: 1; color: var(--sd-bullet); }
.sd-quote {
  position: absolute; left: ${inch(left)}; top: ${inch(quote.text.y)}; width: ${inch(textWidth)}; height: ${inch(quote.text.h)};
  display: flex; align-items: center; overflow: hidden; font-weight: 500; line-height: 1.25; letter-spacing: -0.01em;
}
.sd-quote-by { position: absolute; left: ${inch(left)}; top: ${inch(quote.by.y)}; width: ${inch(textWidth)}; max-height: ${inch(quote.by.h)}; overflow: hidden; font-size: ${pt(quote.by.size)}; color: var(--sd-muted); }
.sd-quote-by > :first-child::before { content: "— "; }
.sd-empty { color: var(--sd-muted); font-weight: 400; }
.sd-title, .sd-photo-title, .sd-hero, .sd-end-title, .sd-section-title, .sd-column-head, .sd-stat, .sd-quote { font-family: var(--sd-head); }
.sd-slide[data-head="regular"] :is(.sd-title, .sd-photo-title, .sd-hero, .sd-end-title, .sd-section-title, .sd-column-head, .sd-stat) { font-weight: 400; }
/* Headings set tight (line-height 1.05–1.15) let g, p and y hang below the last line's box, where overflow: hidden shaved them: room under the text. */
.sd-title, .sd-photo-title, .sd-hero, .sd-end-title, .sd-section-title, .sd-column-head { box-sizing: border-box; padding-bottom: 0.1em; }
/* The big number's line is exactly 1em, so the usual band (18%) began at the digits' tops and looked like it cut them: the PowerPoint's band (markBand, 9%–97%). */
.sd-stat .sd-mark { background: linear-gradient(transparent 9%, var(--sd-mark) 9%, var(--sd-mark) 97%, transparent 97%); }
.sd-slide[data-labels="upper"] :is(.sd-labels, .sd-kicker, .sd-people-label, .sd-timeline-when) { text-transform: uppercase; letter-spacing: 0.08em; }
.sd-slide[data-highlight="off"] .sd-mark { background: none; padding: 0; color: inherit; }
.sd-rule { position: absolute; left: ${inch(left)}; width: ${inch(textWidth)}; height: max(1px, ${u(1)}); background: var(--sd-line); }
.sd-rule-top { top: ${inch(slideDesign.rules.top)}; }
.sd-rule-foot { top: ${inch(slideDesign.rules.foot)}; }
.sd-band { position: absolute; left: 0; top: 0; width: 100%; height: ${inch(slideDesign.band)}; background: var(--sd-mark); }
.sd-bar { position: absolute; left: ${inch(slideDesign.bar.x)}; top: ${inch(frame)}; width: ${inch(slideDesign.bar.w)}; bottom: ${inch(frame)}; background: var(--sd-mark); }
.sd-dashed { position: absolute; inset: ${inch(frame)}; border: max(1px, ${u(1)}) dashed var(--sd-line); }
.sd-header { position: absolute; left: 0; top: 0; width: 100%; height: ${inch(slideDesign.header)}; background: var(--sd-strip); }
.sd-title-rule { position: absolute; left: ${inch(left)}; top: ${inch(slideDesign.titleRule.y)}; width: ${inch(slideDesign.titleRule.short.w)}; height: ${inch(slideDesign.titleRule.short.h)}; background: var(--sd-mark); }
.sd-slide[data-style="split"] .sd-title-rule { width: ${inch(textWidth)}; height: ${inch(slideDesign.titleRule.full.h)}; }
.sd-block { position: absolute; left: 0; top: 0; width: 100%; background: var(--sd-mark); }
.sd-slide[data-style="campus"] .sd-labels { color: var(--sd-strip-ink); }
.sd-slide[data-style="split"] :is(.sd-kicker, .sd-hero, .sd-end-title, .sd-section-title) { color: var(--sd-mark-ink); }
.sd-slide[data-style="split"][data-layout="section"] .sd-labels { color: var(--sd-mark-ink); }
.sd-slide[data-style="split"] .sd-section-bar { background: var(--sd-mark-ink); }
.sd-slide[data-points="dots"] .sd-points li::before { border-radius: 50%; width: 0.4em; height: 0.4em; top: 0.4em; }
.sd-slide[data-points="dashes"] .sd-points li::before { width: 0.55em; height: max(1px, 0.07em); top: 0.6em; }
.sd-slide[data-points="dashes"] .sd-points li { padding-left: 1.3em; }
.sd-slide:is([data-points="numbers"], [data-points="letters"]) .sd-points { counter-reset: sd-point; }
.sd-slide:is([data-points="numbers"], [data-points="letters"]) .sd-points li { counter-increment: sd-point; padding-left: 1.7em; }
.sd-slide:is([data-points="numbers"], [data-points="letters"]) .sd-points li::before { content: counter(sd-point) "."; top: 0; width: auto; height: auto; background: none; color: var(--sd-bullet); font-weight: 700; font-variant-numeric: tabular-nums; }
.sd-slide[data-points="letters"] .sd-points li::before { content: counter(sd-point, lower-alpha) "."; }
.sd-slide[data-style="editorial"] :is(.sd-hero, .sd-end-title) { font-style: italic; }
.sd-edit { outline: none; cursor: text; }
.sd-edit:hover { box-shadow: 0 0 0 max(1px, ${u(1)}) var(--sd-line); }
.sd-edit:focus { box-shadow: 0 0 0 max(1px, ${u(1.5)}) var(--sd-muted); }
.sd-edit:not(li):empty::before { content: attr(data-placeholder); color: var(--sd-muted); font-weight: 400; }
.sd-mark.sd-edit:empty { display: inline-block; min-width: 4em; }
.sd-mark.sd-edit:empty::before { color: var(--sd-mark-ink); opacity: 0.55; }
.sd-points li.sd-edit:empty { min-height: 1.15em; }
.sd-add { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; text-align: inherit; font: inherit; color: var(--sd-muted); }
.sd-add:hover { color: var(--sd-ink); }
.sd-body > .sd-add, .sd-picture-points > .sd-add { height: 100%; text-align: center; font-size: ${pt(16)}; }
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
