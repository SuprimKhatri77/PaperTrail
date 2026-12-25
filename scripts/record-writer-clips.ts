/*
 * Records short screen clips of the "Proposal & report writer" (/tools/project-docs) for the marketing page.
 *
 *   bun scripts/record-writer-clips.ts [scene ...]     (no scene = all of them)
 *
 * Scenes: format, details, ai, diagrams, pages, download, hero. Each writes public/product/writer/<scene>.mp4 and
 * <scene>.webp (a poster from the last frame).
 *
 * Re-run it (all scenes, or just the ones whose screens changed) whenever the writer's UI changes; the clips are
 * driven by the real labels and buttons, so a renamed label shows up as a timeout here.
 *
 * It needs ffmpeg and cwebp on the PATH (brew install ffmpeg webp; machine tools, not project dependencies) and a dev
 * server on BASE_URL (default http://localhost:3010) with a local database. It records Chrome's screencast (CDP) at
 * 1600x1000 (Playwright's recordVideo is too blurry), then builds the video with ffmpeg; cwebp makes the poster.
 *
 * Env:
 *   BASE_URL   the server to drive.
 *   DEMO_CODE  a *report, Manual* code, made in /admin/codes on a local server, for the "download" scene (it uses one
 *              download). Without it that scene is skipped.
 *
 * All demo content is invented.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Locator, type Page } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://localhost:3010";
const demoCode = process.env.DEMO_CODE;
const ffmpeg = "ffmpeg";
const outDir = join(import.meta.dirname, "..", "public", "product", "writer");
// Frames are written here, one folder per scene, and replaced on the next run.
const tmpDir = join(tmpdir(), "hernehoraa-clips");

const project = "Smart Attendance System using Face Recognition";
const students = [
  { name: "Asha Rai", roll: "21" },
  { name: "Bibek Thapa", roll: "22" },
];
const supervisor = "Mr. Ramesh Karki";

/* What an agent might answer to the writer's prompt, for the demo project (matched to the parts by their titles). */
const reply = [
  "```text",
  "@@ title",
  project,
  "@@ acknowledgement",
  "We thank our supervisor, Mr. Ramesh Karki, for his patient guidance throughout this project. We are also grateful to the Department of Computer Science and Information Technology and to our classmates, who gave their faces and their time for testing.",
  "@@ abstract",
  "Marking attendance by roll call takes ten minutes of every class and is easy to fake. This project builds a web system that recognises students from a camera image and marks them present within seconds. It was built with Python, OpenCV and a small Django web app, and tested on a class of forty students.",
  "@@ 1.1 Introduction",
  "Attendance is taken in every class of a college, and most colleges still do it on paper. The sheets are slow to fill, easy to forge, and nobody adds them up until the end of the term.",
  "Face recognition lets a camera at the classroom door do this work. This project builds a system that finds the faces in a photo, matches each to an enrolled student, and records who was present.",
  "@@ 1.2 Problem Statement",
  "Roll call uses up class time, and a friend can answer for an absent student. Teachers who check the sheets later cannot tell a real mark from a false one.",
  "Existing biometric machines are costly and need a queue at the door. A system that uses an ordinary webcam and the students' own faces avoids both problems.",
  "@@ 1.3 Objectives",
  "- To recognise enrolled students from a classroom camera image",
  "- To record attendance automatically and show it to teachers by date and subject",
  "- To keep each student's attendance percentage and warn when it falls below 75%",
  "@@ 1.4 Scope and Limitation",
  "The system covers enrolment, recognition, attendance records and reports for one college. It needs good lighting and a camera facing the students, and it does not recognise faces covered by masks.",
  "@@ 2.1 Background Study",
  "Face recognition has moved from research labs to phones in a decade. Libraries such as OpenCV and dlib now make it possible to build a working recogniser on an ordinary laptop.",
  "@@ 5.2 Testing",
  "The system was tested with forty enrolled students in three rooms, in morning and afternoon light. Each test photo was checked by hand against the attendance the system recorded.",
  "@@ 6.1 Conclusion",
  "The system marked attendance for a class of forty in under a minute, with a recognition accuracy of 94% in the tests. It shows that a low-cost camera is enough to replace paper attendance in a small college.",
  "@@ 6.2 Future Recommendations",
  "A later version could recognise students wearing masks, work on a phone camera, and send a message to parents when a student is absent.",
  "```",
].join("\n");

/*
 * Start-up for each scene: the same device every time, no dev indicator, and a drawn mouse cursor.
 */
const initScript = `(() => {
  try { localStorage.setItem("hh-device", "6f1c2b9e-0d4a-4c1e-9a57-3b8e2f7d1c40"); } catch {}
  const style = document.createElement("style");
  style.textContent = "nextjs-portal { display: none !important; }";
  const cursor = document.createElement("div");
  cursor.setAttribute("aria-hidden", "true");
  cursor.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483647;display:none;";
  cursor.innerHTML =
    '<svg width="22" height="28" viewBox="0 0 22 28" style="position:absolute;left:0;top:0;filter:drop-shadow(0 1px 1px rgba(0,0,0,.3))"><path d="M2 2 L2 22 L7.2 17.4 L10.6 25.6 L14 24.2 L10.6 16.2 L17.6 16 Z" fill="#fff" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/></svg>' +
    '<div class="ring" style="position:absolute;left:-18px;top:-18px;width:36px;height:36px;border-radius:50%;border:2px solid rgba(0,0,0,.55);opacity:0;"></div>';
  const mount = () => {
    document.head.appendChild(style);
    document.documentElement.appendChild(cursor);
  };
  if (document.documentElement) mount(); else document.addEventListener("DOMContentLoaded", mount);
  const ring = () => cursor.querySelector(".ring");
  addEventListener("mousemove", (event) => {
    cursor.style.display = "block";
    cursor.style.transform = "translate(" + event.clientX + "px," + event.clientY + "px)";
  }, true);
  addEventListener("mousedown", () => {
    const element = ring();
    if (element) element.animate([{ opacity: 0.9, transform: "scale(0.3)" }, { opacity: 0, transform: "scale(1.3)" }], { duration: 450, easing: "ease-out" });
  }, true);
})();`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pause = (min = 500, max = 900) => sleep(min + Math.random() * (max - min));

let mouse = { x: 640, y: 400 };

/** Moves the (drawn) cursor to the middle of `target`, calmly. */
async function moveTo(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("no box to move to");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const t0 = Date.now();
  await page.mouse.move(x, y, { steps: 25 });
  if (process.env.DEBUG_TIMES) console.log("moved in", Date.now() - t0, "ms");
  mouse = { x, y };
  await sleep(250);
}

async function clickOn(page: Page, target: Locator, settle = true) {
  await moveTo(page, target);
  await page.mouse.click(mouse.x, mouse.y);
  if (settle) await pause();
}

async function typeInto(page: Page, field: Locator, text: string) {
  await clickOn(page, field, false);
  await field.fill("");
  const t0 = Date.now();
  await field.pressSequentially(text, { delay: 35 });
  if (process.env.DEBUG_TIMES) console.log("typed", text.length, "chars in", Date.now() - t0, "ms");
  await pause();
}

const preview = (page: Page) => page.locator(".pd-preview .pagedjs_pages");

async function pagesShow(page: Page, text: string) {
  await preview(page).getByText(text).first().waitFor({ timeout: 30_000 });
  await page.getByText("Up to date").waitFor({ timeout: 30_000 });
}

/* ---- Helpers shared by the scenes -------------------------------------------------------------------------------- */

/** Opens the writer on a fresh device and starts a report in Tribhuvan University's BSc CSIT format (not recorded). */
async function startReport(page: Page, objectOriented = false) {
  await page.goto(`${baseUrl}/tools/project-docs`);
  await page.getByRole("tab", { name: "Report" }).click();
  await page.getByRole("group", { name: "University" }).getByText("Tribhuvan University", { exact: true }).click();
  await page.getByRole("group", { name: "Program" }).getByText("BSc CSIT", { exact: true }).click();
  await page.getByText("Final project report").click();
  // Its diagrams (use case, sequence, …) are in the object-oriented outline.
  if (objectOriented) await page.getByText("Object-oriented analysis and design").click();
  await page.getByRole("button", { name: "Start writing" }).click();
  await page.getByLabel("Project title").waitFor();
  await pagesShow(page, "A PROJECT REPORT").catch(() => undefined);
}

/** Types the title, the two students (with their roll numbers) and, when not recorded, the supervisor. */
async function fillDetails(page: Page, human: boolean) {
  const put = async (field: Locator, text: string) => {
    if (human) await typeInto(page, field, text);
    else await field.fill(text);
  };
  const roll = page.getByLabel("Exam Roll No.", { exact: true });
  await put(page.getByLabel("Project title", { exact: true }), project);
  await put(page.getByLabel("Student 1 name", { exact: true }), students[0].name);
  await put(roll.nth(0), students[0].roll);
  const add = page.getByRole("button", { name: "Add a student" });
  if (human) await clickOn(page, add);
  else await add.click();
  await put(page.getByLabel("Student 2 name", { exact: true }), students[1].name);
  await put(roll.nth(1), students[1].roll);
  if (!human) {
    await page.getByLabel("College", { exact: true }).fill("Himalaya College of Technology");
    await page.getByLabel("Supervisor", { exact: true }).fill(supervisor);
    await page.getByLabel("Supervisor's academic designation").fill("Lecturer");
    await page.getByLabel("Head of Department / Coordinator").fill("Ms. Sarita Joshi");
    await page.getByLabel("Head's academic designation").fill("Associate Professor");
  }
}

/** Opens Write with AI → Paste its reply and pastes the demo reply. `human` moves the cursor to each button. */
async function pasteReply(page: Page, human: boolean) {
  const open = page.getByRole("button", { name: "Write with AI" });
  if (human) await clickOn(page, open);
  else await open.click();
  const item = page.getByRole("menuitem", { name: "Paste its reply" });
  if (human) await clickOn(page, item);
  else await item.click();
  const panel = page.getByRole("region", { name: "Paste your agent's reply" });
  const box = panel.getByLabel("Its reply");
  await box.waitFor();
  if (human) await moveTo(page, box);
  await box.fill(reply);
  if (human) await pause(900, 1300);
  const fill = panel.getByRole("button", { name: /^Fill in \d+ part/ });
  await fill.waitFor();
  if (human) await clickOn(page, fill);
  else await fill.click();
  await panel.waitFor({ state: "detached" });
}

/** A report with the details and the AI reply in it (not recorded). */
async function filledReport(page: Page) {
  await startReport(page);
  await fillDetails(page, false);
  await pasteReply(page, false);
  await pagesShow(page, "Smart Attendance System");
  await page.getByText("Up to date").waitFor({ timeout: 30_000 });
  // The "Filled in" toast goes by itself.
  await page
    .locator("[data-sonner-toast]")
    .first()
    .waitFor({ state: "detached", timeout: 15_000 })
    .catch(() => undefined);
  await sleep(600);
}

/** Scrolls the pages' scroll box to `to` px over `ms`, eased, steady. */
async function scrollPreview(page: Page, to: number | "end", ms: number) {
  await page.evaluate(
    ([target, duration]) =>
      new Promise<void>((resolve) => {
        let box: HTMLElement | null = document.querySelector(".pd-preview .pagedjs_pages");
        while (
          box &&
          !(box.scrollHeight > box.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))
        )
          box = box.parentElement;
        if (!box) return resolve();
        const scroller = box;
        const from = scroller.scrollTop;
        const end = target === "end" ? scroller.scrollHeight - scroller.clientHeight : (target as number);
        const started = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - started) / (duration as number));
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          scroller.scrollTop = from + (end - from) * eased;
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      }),
    [to, ms] as const,
  );
}

/** The top of the n-th page in its scroll box, for scrolling to it. */
async function pageTop(page: Page, index: number) {
  return page.evaluate((nth) => {
    const sheet = document.querySelectorAll<HTMLElement>(".pd-preview .pagedjs_page")[nth];
    if (!sheet) return 0;
    let box: HTMLElement | null = sheet.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(box).overflowY)))
      box = box.parentElement;
    if (!box) return 0;
    return box.scrollTop + sheet.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
  }, index);
}

/** The top of the first body page showing `text` (the contents page doesn't count, unless `toc`). */
async function pageTopWith(page: Page, text: string, toc = false) {
  const index = await page.evaluate(
    ([wanted, inToc]) =>
      [...document.querySelectorAll<HTMLElement>(".pd-preview .pagedjs_page")].findIndex(
        (sheet) => (inToc || !sheet.querySelector(".pd-toc")) && sheet.textContent?.includes(wanted as string),
      ),
    [text, toc] as const,
  );
  return pageTop(page, Math.max(index, 0));
}

async function pageCount(page: Page) {
  return page.locator(".pd-preview .pagedjs_page").count();
}

/* ---- Scenes ------------------------------------------------------------------------------------------------------ */

type Scene = {
  /** Setup (not recorded): returns what `play` needs. */
  setup: (page: Page, context: BrowserContext) => Promise<void>;
  play: (page: Page) => Promise<void>;
  /**
   * Plays the recording faster than it happened. Typing into the writer re-lays out the pages after every key, so
   * it runs slower than a person types; a clip would be too long at real speed.
   */
  speed?: number;
  /** A higher CRF for busy clips, to keep the file small. */
  crf?: number;
};

const scenes: Record<string, Scene> = {
  format: {
    speed: 1.4,
    setup: async (page) => {
      await page.goto(`${baseUrl}/tools/project-docs`);
      await page.getByRole("tab", { name: "Report" }).waitFor();
    },
    play: async (page) => {
      await pause(600, 800);
      await clickOn(page, page.getByRole("tab", { name: "Report" }));
      await clickOn(page, page.getByRole("button", { name: "Start writing" }));
      await page.getByLabel("Project title").waitFor();
      await pagesShow(page, "A PROJECT REPORT");
      await pause(1200, 1500);
      await clickOn(page, page.getByRole("button", { name: /^Format:/ }));
      await clickOn(page, page.getByRole("menuitem", { name: /Tribhuvan University/ }));
      await clickOn(page, page.getByRole("menuitemradio", { name: /BSc CSIT/ }));
      await page
        .locator(".pd-preview .pagedjs_page")
        .first()
        .getByText("Institute of Science and Technology")
        .waitFor({ timeout: 30_000 });
      await sleep(1800);
    },
  },
  details: {
    speed: 2.7,
    setup: async (page) => {
      await startReport(page);
    },
    play: async (page) => {
      await pause(700, 900);
      await fillDetails(page, true);
      await sleep(1500);
    },
  },
  ai: {
    speed: 1.3,
    setup: async (page) => {
      await startReport(page);
      await fillDetails(page, false);
      await pagesShow(page, "Smart Attendance System");
    },
    play: async (page) => {
      await pause(600, 800);
      await pasteReply(page, true);
      await pagesShow(page, "Face Recognition");
      await sleep(900);
      await scrollPreview(page, await pageTopWith(page, "Problem Statement"), 1400);
      await sleep(1600);
    },
  },
  diagrams: {
    speed: 1.7,
    setup: async (page) => {
      await startReport(page, true);
      await fillDetails(page, false);
      await pagesShow(page, "Smart Attendance System");
    },
    play: async (page) => {
      const form = page;
      await moveTo(page, form.getByLabel("Actor 1", { exact: true }));
      await pause();
      await typeInto(page, form.getByLabel("Actor 1", { exact: true }), "Teacher");
      await clickOn(page, form.getByRole("button", { name: "Use case", exact: true }).first());
      await typeInto(page, form.getByLabel(/^Use case \d+$/).last(), "Mark attendance");
      await clickOn(page, form.getByLabel("Teacher uses Mark attendance"));
      const drawn = preview(page).locator(".pd-diagram-figure").first();
      await drawn.scrollIntoViewIfNeeded();
      await drawn.locator("svg").getByText("Mark attendance").waitFor({ timeout: 30_000 });
      await sleep(2200);
    },
  },
  pages: {
    crf: 29,
    setup: filledReportSetup,
    play: async (page) => {
      await scrollPreview(page, 0, 10);
      await sleep(900);
      for (const top of [
        await pageTopWith(page, "Letter of Approval"),
        await pageTopWith(page, "Table of Contents", true),
        await pageTopWith(page, "Problem Statement"),
      ]) {
        await scrollPreview(page, top, 1300);
        await sleep(1000);
      }
    },
  },
  download: {
    setup: filledReportSetup,
    play: async (page) => {
      const download = page.waitForEvent("download");
      await clickOn(page, page.getByRole("button", { name: "Word", exact: true }));
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await pause(700, 900);
      await typeInto(page, dialog.getByLabel("Code"), demoCode ?? "");
      await clickOn(page, dialog.getByRole("button", { name: "Download" }));
      const file = await download;
      await file.cancel().catch(() => undefined);
      await page.locator("[data-sonner-toast]").filter({ hasText: "downloads left on this code" }).waitFor();
      await sleep(2800);
    },
  },
  hero: {
    crf: 33,
    setup: filledReportSetup,
    play: async (page) => {
      await scrollPreview(page, 0, 10);
      await sleep(600);
      const start = await pageTop(page, 0);
      const end = await pageTop(page, Math.min(6, (await pageCount(page)) - 1));
      await scrollPreview(page, Math.max(start, end), 4500);
      await sleep(400);
      // Back to the cover, so the clip loops.
      await scrollPreview(page, start, 2000);
      await sleep(300);
    },
  },
};

async function filledReportSetup(page: Page) {
  await filledReport(page);
}

/* ---- Recording --------------------------------------------------------------------------------------------------- */

type Frame = { file: string; time: number };

async function record(name: string) {
  const scene = scenes[name];
  const work = join(tmpDir, `frames-${name}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
      colorScheme: "light",
      acceptDownloads: true,
    });
    await context.addInitScript(initScript);
    const page = await context.newPage();
    await scene.setup(page, context);
    await page.mouse.move(640, 700);
    mouse = { x: 640, y: 700 };
    await sleep(500);

    const cdp = await context.newCDPSession(page);
    // Frames are kept in memory (acked first) and written to disk after the screencast stops.
    const received: { data: string; time: number }[] = [];
    cdp.on("Page.screencastFrame", (event) => {
      cdp.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => undefined);
      received.push({ data: event.data, time: event.metadata.timestamp ?? 0 });
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: Number(process.env.JPEG_QUALITY ?? 80),
      maxWidth: 1600,
      maxHeight: 1000,
      everyNthFrame: 1,
    });
    try {
      await sleep(300);
      await scene.play(page);
    } finally {
      await cdp.send("Page.stopScreencast").catch(() => undefined);
    }
    await sleep(200);
    const frames: Frame[] = received.map((frame, index) => {
      const file = join(work, `f${String(index).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(frame.data, "base64"));
      return { file, time: frame.time };
    });
    if (frames.length < 2) throw new Error(`${name}: only ${frames.length} frames`);
    if (process.env.DEBUG_TIMES)
      console.log(`${name}: ${frames.length} frames in ${(frames.at(-1)!.time - frames[0].time).toFixed(1)}s`);

    const speed = scene.speed ?? 1;
    const list = ["ffconcat version 1.0"];
    frames.forEach((frame, index) => {
      const seconds = index + 1 < frames.length ? (frames[index + 1].time - frame.time) / speed : 1.2;
      list.push(`file '${frame.file}'`, `duration ${Math.max(seconds, 0.001).toFixed(4)}`);
    });
    // The concat demuxer ignores the last duration unless the file is repeated.
    list.push(`file '${frames[frames.length - 1].file}'`);
    const listFile = join(work, "list.ffconcat");
    writeFileSync(listFile, `${list.join("\n")}\n`);

    execFileSync(
      ffmpeg,
      [
        ...["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile],
        ...["-vf", "scale=1440:-2:flags=lanczos,format=yuv420p", "-r", "30", "-fps_mode", "cfr"],
        ...["-c:v", "libx264", "-crf", String(process.env.CRF ?? scene.crf ?? 26), "-preset", "slow", "-an"],
        ...["-movflags", "+faststart", join(outDir, `${name}.mp4`)],
      ],
      { stdio: "inherit" },
    );
    // The poster: the last frame as a PNG, then webp (this ffmpeg has no webp encoder; cwebp does).
    const poster = join(work, "poster.png");
    execFileSync(
      ffmpeg,
      [
        "-y",
        "-loglevel",
        "error",
        "-i",
        frames[frames.length - 1].file,
        "-vf",
        "scale=1440:-2:flags=lanczos",
        "-frames:v",
        "1",
        poster,
      ],
      { stdio: "inherit" },
    );
    execFileSync("cwebp", ["-quiet", "-q", "80", poster, "-o", join(outDir, `${name}.webp`)], {
      stdio: "inherit",
    });
    console.log(`${name}: ${frames.length} frames → public/product/writer/${name}.mp4`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(scenes);
  for (const name of names) {
    if (!scenes[name]) throw new Error(`No scene "${name}". Scenes: ${Object.keys(scenes).join(", ")}`);
    if (name === "download" && !demoCode) {
      console.log("download: skipped, DEMO_CODE is not set");
      continue;
    }
    await record(name);
  }
}

await main();
