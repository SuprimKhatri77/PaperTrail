import { describe, expect, test } from "bun:test";

import { deckColors, defaultTheme, newSlide, type Slide, type SlideTheme } from "./slides";
import { deckPptxBlob, withBulletColors, withSlideFixes, withTransition } from "./slides-pptx";
import { crc32, editStoredZip, readZip } from "./stored-zip";

const options = { label: "Solar power", title: "Solar power", author: "Asha", defaultKicker: "BCA" };

async function pptxOf(slides: Slide[], theme: SlideTheme) {
  const { blob } = await deckPptxBlob({ slides, theme }, options);
  return new Uint8Array(await blob.arrayBuffer());
}

const slideXml = (file: Uint8Array, number: number) =>
  new TextDecoder().decode(readZip(file).find((entry) => entry.name === `ppt/slides/slide${number}.xml`)!.data);

describe("the zip of a PowerPoint download", () => {
  test("reads back whole: every entry stored and its CRC right", async () => {
    const file = await pptxOf([{ ...newSlide("points"), points: ["One", "Two"] }], defaultTheme);
    const entries = readZip(file);
    expect(entries.length).toBeGreaterThan(10);
    for (const entry of entries) {
      expect(entry.method).toBe(0);
      expect(crc32(entry.data)).toBe(entry.crc);
      expect(entry.data.length).toBe(entry.size);
    }
  });

  test("an edit changes only the files it names, and keeps every CRC right", async () => {
    const file = await pptxOf([newSlide("points")], defaultTheme);
    const edited = editStoredZip(file, (name) =>
      name === "ppt/slides/slide1.xml" ? (xml) => `${xml}<!-- x -->` : undefined,
    );
    const before = readZip(file);
    const after = readZip(edited);
    expect(after.map((entry) => entry.name)).toEqual(before.map((entry) => entry.name));
    after.forEach((entry, index) => {
      expect(crc32(entry.data)).toBe(entry.crc);
      if (entry.name === "ppt/slides/slide1.xml") expect(slideXml(edited, 1).endsWith("<!-- x -->")).toBe(true);
      else expect(entry.data).toEqual(before[index].data);
    });
  });

  test("isn't a zip: an error, which the bullets' pass turns into the file as it was", () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5]);
    expect(() => readZip(junk)).toThrow();
    expect(withBulletColors(junk, ["FFFFFF"])).toBe(junk);
  });
});

describe("the bullets in the PowerPoint download", () => {
  test("take each slide's bullet colour, as on screen, on dark paper too", async () => {
    const theme: SlideTheme = { ...defaultTheme, paper: "dark", mark: "F1F47E" };
    const slides = [
      { ...newSlide("title"), title: "Solar power" },
      { ...newSlide("points"), points: ["Far from the grid", "Diesel is dear"] },
      {
        ...newSlide("columns"),
        columns: [
          { title: "Before", points: ["Lamps", "No charging"] },
          { title: "After", points: ["Solar"] },
        ],
      },
    ];
    const file = await pptxOf(slides, theme);
    const { bullet } = deckColors(theme);
    const points = slideXml(file, 2);
    const colored = `<a:buClr><a:srgbClr val="${bullet}"/></a:buClr><a:buSzPct val="100000"/><a:buChar`;
    expect(points.split("<a:buChar").length - 1).toBe(2);
    expect(points.split(colored).length - 1).toBe(2);
    // Every bullet of the columns slide too, and nothing added to a slide without bullets.
    const columns = slideXml(file, 3);
    expect(columns.split("<a:buChar").length - 1).toBe(3);
    expect(columns.split(colored).length - 1).toBe(3);
    expect(slideXml(file, 1)).not.toContain("<a:buClr>");
  });
});

describe("a slide's point style in the PowerPoint download", () => {
  test("markers and counted points, each in the slide's bullet colour; unset follows the style", async () => {
    const theme: SlideTheme = { ...defaultTheme, mark: "F1F47E" };
    const color = deckColors(theme).bullet;
    const points = (pointStyle?: Slide["pointStyle"]) => ({
      ...newSlide("points"),
      points: ["One", "Two"],
      pointStyle,
    });
    const file = await pptxOf(
      [points(), points("dots"), points("dashes"), points("numbers"), points("letters")],
      theme,
    );
    const colored = `<a:buClr><a:srgbClr val="${color}"/></a:buClr><a:buSzPct val="100000"/>`;
    // Paper's own marker is a square.
    expect(slideXml(file, 1)).toContain(`${colored}<a:buChar char="&#x25A0;"/>`);
    expect(slideXml(file, 2)).toContain(`${colored}<a:buChar char="&#x25CF;"/>`);
    expect(slideXml(file, 3)).toContain(`${colored}<a:buChar char="&#x2013;"/>`);
    expect(slideXml(file, 4)).toContain(`${colored}<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"`);
    expect(slideXml(file, 5)).toContain(`${colored}<a:buFont typeface="+mj-lt"/><a:buAutoNum type="alphaLcPeriod"`);
  });
});

describe("the slide transitions in the PowerPoint download", () => {
  test("with an animation picked, every slide gets it, right after its colour mapping as the schema orders it", async () => {
    const slides = [{ ...newSlide("title"), title: "Solar power" }, newSlide("points"), newSlide("end")];
    const file = await pptxOf(slides, { ...defaultTheme, transition: "fade" });
    for (const number of [1, 2, 3]) {
      const xml = slideXml(file, number);
      expect(xml).toContain('</p:clrMapOvr><p:transition spd="med"><p:fade/></p:transition></p:sld>');
      expect(xml.match(/<p:transition/g)).toHaveLength(1);
    }
  });

  test("no animation (the default): no transition on any slide", async () => {
    const slides = [newSlide("title"), newSlide("points")];
    for (const theme of [defaultTheme, { ...defaultTheme, transition: "none" as const }]) {
      const file = await pptxOf(slides, theme);
      for (const number of [1, 2]) expect(slideXml(file, number)).not.toContain("<p:transition");
    }
  });

  test("each animation's own PowerPoint effect", () => {
    const xml = "<p:sld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
    expect(withTransition(xml, "slide")).toContain('<p:transition spd="med"><p:cover dir="l"/></p:transition>');
    expect(withTransition(xml, "wipe")).toContain('<p:wipe dir="r"/>');
    expect(withTransition(xml, "zoom")).toContain("<p:zoom/>");
    expect(withTransition(xml, "glide")).toContain("<p:fade/>");
    expect(withTransition(xml, "none")).toBe(xml);
  });

  test("a slide with a transition already keeps it, and a second pass adds nothing", () => {
    const xml = "<p:sld><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
    const once = withTransition(xml, "fade");
    expect(withTransition(once, "fade")).toBe(once);
    const own = "<p:sld><p:clrMapOvr/><p:transition><p:push/></p:transition></p:sld>";
    expect(withTransition(own, "fade")).toBe(own);
  });

  test("not a zip: the file as it was", () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5]);
    expect(withSlideFixes(junk, ["FFFFFF"], "fade")).toBe(junk);
  });
});
