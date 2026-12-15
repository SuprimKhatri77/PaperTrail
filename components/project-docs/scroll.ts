/**
 * Scrolls `target`'s nearest scrolling ancestor so the target sits `offset`
 * pixels below its top. Scrolling the container itself (not scrollIntoView)
 * lets the form and the pages glide at the same time: Chrome stops one smooth
 * scrollIntoView when another starts.
 */
export function scrollToTarget(target: Element, offset = 0) {
  const container = scrollParent(target);
  if (!container) return;
  const top = container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top - offset;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  container.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
}

function scrollParent(element: Element): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/** Whether `target`'s top is in sight in its scrolling ancestor (below its sticky bar, above its bottom edge). */
export function inView(target: Element, top = 48) {
  const container = scrollParent(target);
  if (!container) return true;
  const box = container.getBoundingClientRect();
  const at = target.getBoundingClientRect().top;
  return at >= box.top + top && at <= box.bottom - 48;
}
