import type { Gap } from "@/lib/project-docs/checks";

/*
 * "Next to fill in": where in the form the next thing still to fill in is,
 * after where the student is. The stops are the parts with something left
 * (one per part), and on the cover details each missing field; they're put in
 * the form's order by where they sit in the page, so a part inside a folded
 * chapter has its place too.
 */

export type Stop = {
  /** The part's id: its form anchor is `edit-<id>`. */
  target: string;
  /** The field to put the cursor in, when the stop is one field (on the cover details). */
  field?: HTMLElement;
  /** The element that places the stop in the form: the field, else the part. */
  element: Element;
};

/** A cover detail's gap id → its fields' `data-field` (where they differ: the students' names, their roll numbers). */
const detailFields: Record<string, string> = { students: "name", roll: "rollNo" };

/** The stops for `gaps` in `pane`, in the form's order. */
export function stopsIn(pane: HTMLElement, gaps: readonly Gap[]): Stop[] {
  const stops: Stop[] = [];
  const parts = new Set<string>();
  for (const gap of gaps) {
    const anchor = pane.querySelector(`[id="edit-${CSS.escape(gap.target)}"]`);
    if (!anchor) continue;
    if (gap.target === "details") {
      const field = firstEmpty(anchor, `[data-field="${detailFields[gap.id] ?? gap.id}"]`);
      if (field) {
        stops.push({ target: gap.target, field, element: field });
        continue;
      }
    }
    if (parts.has(gap.target)) continue;
    parts.add(gap.target);
    stops.push({ target: gap.target, element: anchor });
  }
  return stops.sort((a, b) =>
    a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
}

/**
 * The stop after `here` (the field the student is in), or, with no field, after the top of the form in view; after
 * the last one, the first again. Null when nothing is left.
 */
export function nextStop(stops: readonly Stop[], pane: HTMLElement, here: Element | null): Stop | null {
  if (stops.length === 0) return null;
  // Not the stop the student is in.
  const elsewhere = stops.filter((stop) => !(here && (stop.element === here || stop.element.contains(here))));
  const after = here
    ? elsewhere.find((stop) => here.compareDocumentPosition(stop.element) & Node.DOCUMENT_POSITION_FOLLOWING)
    : elsewhere.find(
        (stop) => onScreen(stop.element).getBoundingClientRect().top > pane.getBoundingClientRect().top + 4,
      );
  return after ?? elsewhere[0] ?? stops[0];
}

/**
 * Where to put the cursor in a stop: its field, or the part's first empty box (its own, not a sub-section's). Null
 * when it has none (e.g. a figure missing only its image).
 */
export function fieldOf(stop: Stop, pane: HTMLElement): HTMLElement | null {
  if (stop.field) return stop.field.isConnected ? stop.field : null;
  const anchor = pane.querySelector(`[id="edit-${CSS.escape(stop.target)}"]`);
  return anchor ? firstEmpty(anchor) : null;
}

const boxes =
  'input:not([type="hidden"], [type="file"], [type="checkbox"], [type="radio"]), textarea, [contenteditable="true"]';

/** The first empty, enabled box in `part` (matching `only`, if given) that is the part's own, not a sub-section's. */
function firstEmpty(part: Element, only?: string): HTMLElement | null {
  for (const box of part.querySelectorAll<HTMLElement>(only ?? boxes)) {
    if (box.closest('[id^="edit-"]') !== part) continue;
    if (box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement) {
      if (!box.disabled && !box.readOnly && !box.value.trim()) return box;
    } else if (!box.textContent?.trim()) {
      return box;
    }
  }
  return null;
}

/** `element`, or its nearest ancestor on screen when it's in a folded section (hidden, so it has no box). */
function onScreen(element: Element): Element {
  let node: Element | null = element;
  while (node && node.getClientRects().length === 0) node = node.parentElement;
  return node ?? element;
}
