import {
  type FigureBlock,
  type GanttColor,
  figureBlock,
  type Gantt,
  type GanttTask,
  type GanttUnit,
  maxGanttPeriods,
  newId,
  type Section,
} from "./model";

/*
 * A Gantt chart figure: rows of tasks, each with the steps under it, across
 * a number of weeks (or months, or days). A task with steps runs from its
 * first step's start to its last step's end; its own weeks only count when
 * it has none. The pages and Word draw it as a table: the task names, then
 * one column per week with the weeks it runs in shaded.
 */

export const ganttUnitNames: Record<GanttUnit, { plural: string; one: string }> = {
  week: { plural: "Weeks", one: "Week" },
  month: { plural: "Months", one: "Month" },
  day: { plural: "Days", one: "Day" },
};

/** Each colour's bar for a task and the lighter one for its steps, as hex for the pages and Word. Print-friendly. */
export const ganttPalette: Record<GanttColor, { name: string; task: string; step: string }> = {
  grey: { name: "Grey", task: "595959", step: "A6A6A6" },
  blue: { name: "Blue", task: "2F5597", step: "9DC3E6" },
  green: { name: "Green", task: "548235", step: "A9D18E" },
  orange: { name: "Orange", task: "C55A11", step: "F4B183" },
  red: { name: "Red", task: "C0504D", step: "E6B9B8" },
  purple: { name: "Purple", task: "7030A0", step: "C9A9E0" },
};

function task(name: string, start: number, end: number, step = false): GanttTask {
  return { id: newId(), name, step, start, end };
}

/** What a new chart starts with: the usual phases of a BCA project over 12 weeks, for the student to change. */
export function defaultGantt(): Gantt {
  return {
    unit: "week",
    periods: 12,
    tasks: [
      task("Requirement Analysis", 1, 2),
      task("Requirement gathering", 1, 1, true),
      task("Feasibility study", 1, 2, true),
      task("System Design", 3, 4),
      task("Database design", 3, 3, true),
      task("Interface design", 3, 4, true),
      task("Development", 5, 9),
      task("Frontend development", 5, 8, true),
      task("Backend development", 5, 9, true),
      task("Testing", 9, 11),
      task("Unit testing", 9, 10, true),
      task("System testing", 10, 11, true),
      task("Deployment", 11, 12),
      task("Documentation", 1, 12),
    ],
  };
}

/** A figure that is a Gantt chart. */
export function ganttFigure(caption = "Gantt Chart"): FigureBlock {
  return { ...figureBlock(caption), width: 100, gantt: defaultGantt() };
}

/** Whether any figure in these sections is a Gantt chart. */
export function hasGanttChart(sections: Section[]): boolean {
  return sections.some(
    (section) =>
      section.blocks.some((block) => block.type === "figure" && block.gantt !== undefined) ||
      hasGanttChart(section.children),
  );
}

export type GanttRow = {
  task: GanttTask;
  /** Drawn as a step (a step with no task above it is drawn as a task). */
  step: boolean;
  /** Whether its weeks come from its steps. */
  spansSteps: boolean;
  start: number;
  end: number;
  /** Its task's colour (a step takes its task's). */
  color: GanttColor;
  /** The bar's fill, hex without "#". */
  fill: string;
};

const clamp = (value: number, periods: number) => Math.min(Math.max(Math.round(value) || 1, 1), periods);

/** The rows as drawn: each one's weeks within the chart, a task with steps spanning them. */
export function ganttRows(gantt: Gantt): GanttRow[] {
  const rows: GanttRow[] = [];
  let parent: GanttRow | null = null;
  for (const task of gantt.tasks) {
    let start = clamp(task.start, gantt.periods);
    let end = clamp(task.end, gantt.periods);
    if (start > end) [start, end] = [end, start];
    const step = task.step && parent !== null;
    const color = step && parent ? parent.color : (task.color ?? "grey");
    const fill = ganttPalette[color][step ? "step" : "task"];
    const row: GanttRow = { task, step, spansSteps: false, start, end, color, fill };
    if (step && parent) {
      parent.start = parent.spansSteps ? Math.min(parent.start, start) : start;
      parent.end = parent.spansSteps ? Math.max(parent.end, end) : end;
      parent.spansSteps = true;
    } else {
      parent = row;
    }
    rows.push(row);
  }
  return rows;
}

/** Where the group of `index` (a task and its steps, or a lone step) ends, exclusive. */
function groupEnd(tasks: GanttTask[], index: number) {
  if (tasks[index]?.step) return index + 1;
  let end = index + 1;
  while (tasks[end]?.step) end++;
  return end;
}

/** Where the group before `index` starts. */
function groupStartBefore(tasks: GanttTask[], index: number) {
  let start = index - 1;
  while (start > 0 && tasks[start].step) start--;
  return start;
}

/** The colour every task shares, or null when they differ. */
export function chartColor(gantt: Gantt): GanttColor | null {
  const colors = new Set(
    ganttRows(gantt)
      .filter((row) => !row.step)
      .map((row) => row.color),
  );
  return colors.size === 1 ? [...colors][0] : colors.size === 0 ? "grey" : null;
}

/** Edits to a chart; each returns a new one. */
export const ganttEdits = {
  /** A task's colour (its steps follow it). */
  setColor(gantt: Gantt, id: string, color: GanttColor): Gantt {
    return { ...gantt, tasks: gantt.tasks.map((item) => (item.id === id ? { ...item, color } : item)) };
  },

  /** One colour for every task. */
  setAllColors(gantt: Gantt, color: GanttColor): Gantt {
    return { ...gantt, tasks: gantt.tasks.map((item) => ({ ...item, color })) };
  },

  /** A new task at the end, starting where the chart's last row ends. */
  addTask(gantt: Gantt): Gantt {
    const last = ganttRows(gantt).at(-1);
    const start = last ? Math.min(last.end + 1, gantt.periods) : 1;
    const color = chartColor(gantt);
    const added = task("", start, start);
    // When every task shares a colour, the new one does too.
    return { ...gantt, tasks: [...gantt.tasks, color && color !== "grey" ? { ...added, color } : added] };
  },

  /** A new step at the end of the steps of the task `id`. */
  addStep(gantt: Gantt, id: string): Gantt {
    const index = gantt.tasks.findIndex((item) => item.id === id);
    if (index === -1) return gantt;
    const end = groupEnd(gantt.tasks, index);
    const row = ganttRows(gantt)[end - 1];
    return { ...gantt, tasks: gantt.tasks.toSpliced(end, 0, task("", row.start, row.start, true)) };
  },

  /** Changes a row; a start after the end moves the end along, and the other way round. */
  setTask(gantt: Gantt, id: string, patch: Partial<Pick<GanttTask, "name" | "start" | "end">>): Gantt {
    return {
      ...gantt,
      tasks: gantt.tasks.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (patch.start !== undefined) {
          next.start = clamp(patch.start, gantt.periods);
          if (next.start > next.end) next.end = next.start;
        } else if (patch.end !== undefined) {
          next.end = clamp(patch.end, gantt.periods);
          if (next.end < next.start) next.start = next.end;
        }
        return next;
      }),
    };
  },

  /** Removes a row; a task takes its steps with it. */
  remove(gantt: Gantt, id: string): Gantt {
    const index = gantt.tasks.findIndex((item) => item.id === id);
    if (index === -1) return gantt;
    return { ...gantt, tasks: gantt.tasks.toSpliced(index, groupEnd(gantt.tasks, index) - index) };
  },

  /** The rows a removal takes: the row and, for a task, its steps. */
  removed(gantt: Gantt, id: string): GanttTask[] {
    const index = gantt.tasks.findIndex((item) => item.id === id);
    return index === -1 ? [] : gantt.tasks.slice(index, groupEnd(gantt.tasks, index));
  },

  /**
   * Moves a row up or down: a task with its steps past the task next to it,
   * a step past the row next to it (so it can move under another task).
   */
  move(gantt: Gantt, id: string, direction: -1 | 1): Gantt {
    const tasks = gantt.tasks;
    const index = tasks.findIndex((item) => item.id === id);
    if (index === -1) return gantt;
    const end = groupEnd(tasks, index);
    const group = tasks.slice(index, end);
    if (direction === -1) {
      if (index === 0) return gantt;
      const to = tasks[index].step ? index - 1 : groupStartBefore(tasks, index);
      return { ...gantt, tasks: [...tasks.slice(0, to), ...group, ...tasks.slice(to, index), ...tasks.slice(end)] };
    }
    if (end >= tasks.length) return gantt;
    const after = tasks[index].step ? end + 1 : groupEnd(tasks, end);
    return { ...gantt, tasks: [...tasks.slice(0, index), ...tasks.slice(end, after), ...group, ...tasks.slice(after)] };
  },

  /** Makes a row a step of the task above it, or a task of its own again. */
  setStep(gantt: Gantt, id: string, step: boolean): Gantt {
    const index = gantt.tasks.findIndex((item) => item.id === id);
    if (index <= 0 && step) return gantt;
    return { ...gantt, tasks: gantt.tasks.map((item) => (item.id === id ? { ...item, step } : item)) };
  },

  /**
   * Changes how many columns there are. The rows keep their weeks: drawn,
   * a row past the new end stops at it, and going back brings it out again.
   */
  setPeriods(gantt: Gantt, periods: number): Gantt {
    return { ...gantt, periods: Math.min(Math.max(Math.round(periods) || 1, 1), maxGanttPeriods) };
  },
};
