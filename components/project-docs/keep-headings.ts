/*
 * Keeps a heading off the bottom of a page when none of its text fits under
 * it. pagedjs honours `break-after: avoid` only when the next block starts
 * wholly below the page; when the block starts just above the edge and its
 * first line doesn't fit, pagedjs breaks inside it at its very start, and the
 * heading is left alone as the page's last line. With at least one line of
 * text under it, a heading may end a page.
 */

/** What moves with the block it introduces: headings and a table's caption. */
const leading = "h2, h3, h4, .pd-table-caption";

/** Whether `range` holds anything printed: text, an image or a table. */
function hasContent(range: Range) {
  if (range.toString().trim()) return true;
  const fragment = range.cloneContents();
  return fragment.querySelector("img, table, hr") !== null;
}

/**
 * The overflow to use instead of `overflow` (pagedjs moves everything from
 * its start to the next page), or undefined to keep pagedjs's own.
 */
export function keepHeadingWithText(overflow: Range | undefined, rendered: Element): Range | undefined {
  // pagedjs asks on every page, with nothing when the page isn't full.
  if (!overflow) return undefined;
  const start = overflow.startContainer;
  const node = start instanceof Element ? (start.childNodes[overflow.startOffset] ?? start) : start;
  const block = node instanceof Element ? node : node.parentElement;
  if (!block || !rendered.contains(block)) return undefined;

  // Something of the block stays on this page: the heading isn't alone.
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(overflow.startContainer, overflow.startOffset);
  if (hasContent(before)) return undefined;

  // Up to the outermost element that starts where the break is (a list's first item's first paragraph is the list).
  let outer: Element = block;
  while (outer.parentElement && outer.parentElement !== rendered && !previousContent(outer))
    outer = outer.parentElement;

  // The headings (and caption) just before it, earliest first.
  let first: Element | null = null;
  for (let previous = previousContent(outer); previous?.matches(leading); previous = previousContent(previous))
    first = previous;
  if (!first) return undefined;

  // A heading that already opens the page stays: moving it would only leave an empty page.
  const above = document.createRange();
  above.setStart(rendered, 0);
  above.setEndBefore(first);
  if (!hasContent(above)) return undefined;

  const moved = document.createRange();
  moved.setStartBefore(first);
  moved.setEnd(overflow.endContainer, overflow.endOffset);
  return moved;
}

/** The previous sibling element that prints something, skipping empty ones. */
function previousContent(element: Element): Element | null {
  for (let previous = element.previousElementSibling; previous; previous = previous.previousElementSibling) {
    if (previous.textContent?.trim() || previous.querySelector("img, table")) return previous;
  }
  return null;
}

/**
 * A heading that opens a page starts at its top, as in Word: its space
 * above is for what comes before it on the same page. Run as pagedjs places
 * each element, so the page is filled knowing it.
 */
export function dropTopMargin(placed: Node) {
  if (!(placed instanceof HTMLElement) || !placed.matches("h2, h3, h4")) return;
  const page = placed.closest(".pagedjs_page_content");
  if (!page) return;
  const above = document.createRange();
  above.setStart(page, 0);
  above.setEndBefore(placed);
  if (!hasContent(above)) placed.style.marginTop = "0";
}

let registered = false;

/** Adds the rules to pagedjs (its handlers are global to the module, so once). */
export function registerKeepHeadings({ Handler, registerHandlers }: typeof import("pagedjs")) {
  if (registered) return;
  registered = true;
  class KeepHeadings extends Handler {
    onOverflow(overflow: Range | undefined, rendered: Element) {
      return keepHeadingWithText(overflow, rendered);
    }
    renderNode(placed: Node) {
      dropTopMargin(placed);
    }
  }
  registerHandlers(KeepHeadings);
}
