"use client";

import { type ElementType, type FocusEvent, type KeyboardEvent, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

import { cn } from "@/lib/utils";

/*
 * Typing on the slide itself: text the big preview lets the student click and
 * edit in place. Plain text only, no newlines (a slide's title and points are
 * single lines), and the slide's own CSS styles it, so what you type is what
 * the slide shows.
 */

/** Where the caret is in the element's text (its end when nothing is selected in it). */
export function caretOffset(element: HTMLElement): number {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !element.contains(selection.anchorNode)) {
    return element.textContent?.length ?? 0;
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  range.setEnd(selection.anchorNode as Node, selection.anchorOffset);
  return range.toString().length;
}

/** Puts the caret `offset` characters into the element's text (clamped to it). */
export function placeCaret(element: HTMLElement, offset: number) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  const text = element.firstChild;
  if (text && text.nodeType === Node.TEXT_NODE) {
    range.setStart(text, Math.max(0, Math.min(offset, text.textContent?.length ?? 0)));
  } else {
    range.setStart(element, 0);
  }
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

type EditableTag = "h2" | "span" | "li" | "p";

/**
 * One editable line. Uncontrolled: React sets its text only when the text
 * differs and the line isn't being typed in, so typing isn't overwritten and
 * an edit made in the form under the slide still shows. It has no children
 * for the same reason: React must not patch text the browser has edited.
 */
export function EditableText({
  as,
  value,
  onChange,
  onEnter,
  onBackspaceAtStart,
  label,
  placeholder,
  className,
}: {
  as: EditableTag;
  value: string;
  onChange: (text: string) => void;
  /** Enter, with the caret's place in the text. Without it Enter just leaves the line. */
  onEnter?: (caret: number, element: HTMLElement) => void;
  /** Backspace with the caret at the very start: true when it did something (then the key is spent). */
  onBackspaceAtStart?: (element: HTMLElement) => boolean;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const Tag = as as ElementType;

  useLayoutEffect(() => {
    const element = ref.current;
    if (element && value !== element.textContent && element !== document.activeElement) element.textContent = value;
  });

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const element = event.currentTarget;
    if (event.key === "Escape") {
      element.blur();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.nativeEvent.isComposing) return;
      if (onEnter) onEnter(caretOffset(element), element);
      else element.blur();
    } else if (event.key === "Backspace" && onBackspaceAtStart) {
      const selection = window.getSelection();
      if (selection?.isCollapsed && caretOffset(element) === 0 && onBackspaceAtStart(element)) event.preventDefault();
    }
  }

  return (
    <Tag
      ref={ref}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      aria-label={label}
      data-placeholder={placeholder}
      data-edit-item=""
      className={cn("sd-edit", className)}
      onKeyDown={onKeyDown}
      onInput={(event: React.FormEvent<HTMLElement>) => {
        const element = event.currentTarget;
        // An emptied line can keep a <br>, which would hide the placeholder.
        if (element.textContent === "") element.textContent = "";
        onChange((element.textContent ?? "").replace(/\s*\n\s*/g, " "));
      }}
    />
  );
}

/**
 * A slide's points (or the lines of the title and end slides) as editable
 * lines. Enter splits a line at the caret, Backspace at the start of one joins
 * it to the one above, empty lines stay while the student is in the list and
 * go once they leave it, and with none a button adds the first.
 */
export function EditableLines({
  as,
  itemAs,
  className,
  style,
  points,
  onPoints,
  itemLabel,
  addLabel,
  placeholder,
}: {
  as: "ul" | "div";
  itemAs: "li" | "p";
  className?: string;
  style?: React.CSSProperties;
  points: string[];
  onPoints: (points: string[]) => void;
  /** "Point" or "Line": each is named with its number. */
  itemLabel: string;
  addLabel: string;
  placeholder?: string;
}) {
  const host = useRef<HTMLElement>(null);
  const Wrapper = as as ElementType;

  const items = () => [...(host.current?.querySelectorAll<HTMLElement>("[data-edit-item]") ?? [])];
  function focusAt(index: number, offset: number) {
    const element = items()[index];
    if (!element) return;
    element.focus();
    placeCaret(element, offset);
  }

  function split(index: number, caret: number, element: HTMLElement) {
    const text = element.textContent ?? "";
    const before = text.slice(0, caret).trim();
    const after = text.slice(caret).trim();
    element.textContent = before;
    flushSync(() => onPoints([...points.slice(0, index), before, after, ...points.slice(index + 1)]));
    focusAt(index + 1, 0);
  }

  function join(index: number, element: HTMLElement) {
    if (index === 0) return false;
    const previous = points[index - 1];
    const current = element.textContent ?? "";
    const joined = previous + (previous && current ? " " : "") + current;
    // The line above takes the focus (and the joined text) first, so the lines moving up don't land on the one typed in.
    const above = items()[index - 1];
    above.textContent = joined;
    above.focus();
    placeCaret(above, previous.length);
    flushSync(() => onPoints([...points.slice(0, index - 1), joined, ...points.slice(index + 1)]));
    return true;
  }

  // Leaving the list drops the lines left empty.
  function onBlur(event: FocusEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    if (points.some((point) => !point.trim())) onPoints(points.filter((point) => point.trim()));
  }

  if (points.length === 0) {
    const add = (
      <button
        type="button"
        className="sd-add"
        onClick={() => {
          flushSync(() => onPoints([""]));
          focusAt(0, 0);
        }}
      >
        {addLabel}
      </button>
    );
    // The lines keep their place on the slide; a list's button fills the slide's body.
    return as === "div" ? (
      <Wrapper ref={host} className={className} style={style}>
        {add}
      </Wrapper>
    ) : (
      add
    );
  }

  return (
    <Wrapper ref={host} className={className} style={style} onBlur={onBlur}>
      {points.map((point, index) => (
        <EditableText
          key={index}
          as={itemAs}
          value={point}
          label={`${itemLabel} ${index + 1}`}
          placeholder={placeholder}
          onChange={(text) => onPoints(points.map((each, at) => (at === index ? text : each)))}
          onEnter={(caret, element) => split(index, caret, element)}
          onBackspaceAtStart={(element) => join(index, element)}
        />
      ))}
    </Wrapper>
  );
}
