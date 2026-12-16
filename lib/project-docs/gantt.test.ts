import { describe, expect, test } from "bun:test";

import { chartColor, defaultGantt, ganttEdits, ganttFigure, ganttPalette, ganttRows, hasGanttChart } from "./gantt";
import { proposalHtml } from "./html";
import { type Gantt, projectDocSchema } from "./model";
import { newDoc, newProposal } from "./outlines";

function chart(...rows: [name: string, start: number, end: number, step?: boolean][]): Gantt {
  return {
    unit: "week",
    periods: 10,
    tasks: rows.map(([name, start, end, step = false]) => ({ id: name, name, start, end, step })),
  };
}

const names = (gantt: Gantt) => gantt.tasks.map((task) => `${task.step ? "  " : ""}${task.name}`);

describe("Gantt chart rows", () => {
  test("a task with steps runs from its first step to its last; on its own it keeps its weeks", () => {
    const rows = ganttRows(
      chart(["Design", 1, 1], ["Database", 3, 4, true], ["Interface", 2, 3, true], ["Docs", 2, 9]),
    );
    expect(rows.map((row) => [row.task.name, row.start, row.end, row.step, row.spansSteps])).toEqual([
      ["Design", 2, 4, false, true],
      ["Database", 3, 4, true, false],
      ["Interface", 2, 3, true, false],
      ["Docs", 2, 9, false, false],
    ]);
  });

  test("weeks past the chart's end stop at it, and a step with no task above is drawn as a task", () => {
    const gantt = { ...chart(["Lone", 2, 3, true], ["Late", 8, 14]), periods: 10 };
    gantt.tasks[1].end = 14;
    const rows = ganttRows({ ...gantt, periods: 6 });
    expect(rows[0].step).toBe(false);
    expect([rows[1].start, rows[1].end]).toEqual([6, 6]);
  });

  test("fewer columns keep the rows' weeks, so going back brings them out again", () => {
    const gantt = chart(["Docs", 1, 9]);
    const back = ganttEdits.setPeriods(ganttEdits.setPeriods(gantt, 4), 10);
    expect(ganttRows(back)[0].end).toBe(9);
    expect(ganttEdits.setPeriods(gantt, 99).periods).toBe(30);
    const renamed = ganttEdits.setTask(ganttEdits.setPeriods(gantt, 4), "Docs", { name: "Report" });
    expect(renamed.tasks[0]).toMatchObject({ name: "Report", start: 1, end: 9 });
  });
});

describe("Gantt chart edits", () => {
  const sample = () =>
    chart(["A", 1, 2], ["a1", 1, 1, true], ["a2", 2, 2, true], ["B", 3, 4], ["b1", 3, 4, true], ["C", 5, 6]);

  test("a start after the end moves the end along, and the other way round", () => {
    const gantt = chart(["A", 2, 4]);
    expect(ganttEdits.setTask(gantt, "A", { start: 6 }).tasks[0]).toMatchObject({ start: 6, end: 6 });
    expect(ganttEdits.setTask(gantt, "A", { end: 1 }).tasks[0]).toMatchObject({ start: 1, end: 1 });
  });

  test("a task moves with its steps past the next task; a step moves past one row, under another task", () => {
    expect(names(ganttEdits.move(sample(), "A", 1))).toEqual(["B", "  b1", "A", "  a1", "  a2", "C"]);
    expect(names(ganttEdits.move(sample(), "C", -1))).toEqual(["A", "  a1", "  a2", "C", "B", "  b1"]);
    expect(names(ganttEdits.move(sample(), "a2", 1))).toEqual(["A", "  a1", "B", "  a2", "  b1", "C"]);
    expect(names(ganttEdits.move(sample(), "A", -1))).toEqual(names(sample()));
  });

  test("removing a task takes its steps; a step goes alone", () => {
    expect(names(ganttEdits.remove(sample(), "A"))).toEqual(["B", "  b1", "C"]);
    expect(ganttEdits.removed(sample(), "A").map((task) => task.name)).toEqual(["A", "a1", "a2"]);
    expect(names(ganttEdits.remove(sample(), "a1"))).toEqual(["A", "  a2", "B", "  b1", "C"]);
  });

  test("a new step goes after the task's last step; a new task starts after the last row", () => {
    const withStep = ganttEdits.addStep(sample(), "A");
    expect(names(withStep)).toEqual(["A", "  a1", "  a2", "  ", "B", "  b1", "C"]);
    expect(ganttEdits.addTask(sample()).tasks.at(-1)).toMatchObject({ name: "", step: false, start: 7, end: 7 });
  });

  test("the first row can't be a step", () => {
    expect(ganttEdits.setStep(sample(), "A", true)).toEqual(sample());
    expect(names(ganttEdits.setStep(sample(), "B", true))).toEqual(["A", "  a1", "  a2", "  B", "  b1", "C"]);
  });
});

describe("Gantt chart colours", () => {
  const sample = () => chart(["A", 1, 2], ["a1", 1, 1, true], ["B", 3, 4]);

  test("bars are grey until picked; a step takes a lighter shade of its task's colour", () => {
    expect(ganttRows(sample()).map((row) => row.fill)).toEqual([
      ganttPalette.grey.task,
      ganttPalette.grey.step,
      ganttPalette.grey.task,
    ]);
    const green = ganttEdits.setColor(sample(), "A", "green");
    expect(ganttRows(green).map((row) => row.fill)).toEqual([
      ganttPalette.green.task,
      ganttPalette.green.step,
      ganttPalette.grey.task,
    ]);
    expect(chartColor(green)).toBeNull();
  });

  test("one colour for all, and a new task takes it", () => {
    const blue = ganttEdits.setAllColors(sample(), "blue");
    expect(chartColor(blue)).toBe("blue");
    expect(ganttRows(ganttEdits.addTask(blue)).at(-1)?.color).toBe("blue");
    expect(chartColor(sample())).toBe("grey");
  });
});

describe("Gantt chart figures", () => {
  test("new documents start their Gantt chart slots as charts", () => {
    for (const doc of [
      newProposal("guidelines"),
      newProposal("classic"),
      newDoc("report", "guidelines"),
      newDoc("report", "classic"),
    ]) {
      const figures = JSON.stringify(doc.sections);
      expect(figures).toContain('"caption":"Gantt Chart"');
      expect(figures).toContain('"gantt":');
    }
    expect(defaultGantt().tasks.length).toBeGreaterThan(5);
    const doc = newProposal();
    expect(hasGanttChart(doc.sections)).toBe(true);
    const strip = (sections: typeof doc.sections): typeof doc.sections =>
      sections.map((section) => ({
        ...section,
        blocks: section.blocks.map((block) => (block.type === "figure" ? { ...block, gantt: undefined } : block)),
        children: strip(section.children),
      }));
    expect(hasGanttChart(strip(doc.sections))).toBe(false);
  });

  test("the pages draw the chart as a table with its caption, the bars shaded", () => {
    const doc = newProposal();
    const figure = ganttFigure();
    figure.gantt = chart(["Design", 2, 3], ["Database <db>", 2, 2, true]);
    doc.sections[0].blocks = [figure];
    const html = proposalHtml(doc, new Map());
    expect(html).toContain('<figure class="pd-figure pd-gantt-figure"');
    expect(html).toContain('<th colspan="10">Weeks</th>');
    expect(html).toContain("Database &lt;db&gt;");
    expect(html).toContain(`<td class="pd-bar" style="background:#${ganttPalette.grey.task}"></td>`);
    expect(html).toContain('<td class="pd-gantt-name" data-gantt-task="Design">Design</td>');
    expect(html).toContain(": Gantt Chart</figcaption>");
    // Design spans its one step: week 2 only.
    const bars = (row: string) =>
      [...row.matchAll(/<td( class="pd-bar"[^>]*)?><\/td>/g)].map((match) => (match[1] ? 1 : 0)).join("");
    expect(bars(html.match(/<tr class="pd-gantt-task">.*?<\/tr>/)![0])).toBe("0100000000");
    expect(bars(html.match(/<tr class="pd-gantt-step">.*?<\/tr>/)![0])).toBe("0100000000");
  });

  test("drafts keep their charts, and older figures without one still open", () => {
    const doc = newProposal();
    const parsed = projectDocSchema.parse(JSON.parse(JSON.stringify(doc)));
    expect(parsed).toEqual(doc);
    const raw = JSON.parse(JSON.stringify(doc));
    raw.sections[0].blocks = [{ id: "f1", type: "figure", imageId: null, caption: "Old", width: 70 }];
    expect(projectDocSchema.parse(raw).sections[0].blocks[0]).toMatchObject({ type: "figure", caption: "Old" });
  });
});
