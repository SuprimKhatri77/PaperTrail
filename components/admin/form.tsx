"use client";

import type { Route } from "next";
import { Fragment, type FormEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Corners } from "@/components/landing/frame";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

/*
 * The admin's form kit. A form uses the page's width instead of one tall
 * column:
 *
 *   ┌ main ───────────────────────────────┬ aside (sticky) ─────┐
 *   │ FormGroup  Identity · one-line help │ Preview: how it     │
 *   │   [Name ············] [Short name]  │ looks on the site   │
 *   │   [URL name ········] [Location  ]  │                     │
 *   │ FormGroup  About                    │ What happens next   │
 *   │   [Description ··················]  │                     │
 *   │ SaveBar  ● Unsaved changes  [Save]  │                     │
 *   └─────────────────────────────────────┴─────────────────────┘
 *
 * On phones the aside follows the fields. AdminForm wires it up: it reads
 * the inputs as you type (for the preview and the "unsaved" state), saves on
 * ⌘/Ctrl + Enter, can discard edits, and warns before closing the tab with
 * unsaved changes.
 */

export type FormValues = Record<string, string>;

function readValues(form: HTMLFormElement): FormValues {
  const values: FormValues = {};
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string") values[key] = value;
  }
  return values;
}

function differs(a: FormValues, b: FormValues) {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[key] ?? "") !== (b[key] ?? "")) return true;
  }
  return false;
}

/**
 * The form's values as you type, by input name: pass `track` to the form's
 * onChange. Read on the next frame, so fields that follow others (the URL
 * name follows the name) have re-rendered by then.
 */
export function useLiveValues(initial: FormValues) {
  const [values, setValues] = useState(initial);
  function track(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    requestAnimationFrame(() => setValues(readValues(form)));
  }
  return { values, setValues, track };
}

/**
 * Saves the form on ⌘/Ctrl + Enter, from any field (Enter alone adds a line
 * in a description). Does nothing while the submit button is disabled or
 * busy: requestSubmit() alone would ignore that.
 */
/**
 * For forms that create a record. Next keeps the last few pages mounted
 * (hidden) after you navigate away, so the form would come back as it was
 * left: filled in, and locked by the save that already finished. Call the
 * returned function once the record is saved; `reset` then runs as the page
 * is hidden, so the next visit starts blank. A draft left without saving
 * is kept.
 */
export function useResetAfterLeaving(reset: () => void) {
  const saved = useRef(false);
  const latest = useRef(reset);
  useLayoutEffect(() => {
    latest.current = reset;
  });
  // A layout effect's cleanup runs when the page is hidden (and on unmount).
  useLayoutEffect(
    () => () => {
      if (!saved.current) return;
      saved.current = false;
      latest.current();
    },
    [],
  );
  return () => {
    saved.current = true;
  };
}

export function submitOnModEnter(event: React.KeyboardEvent<HTMLFormElement>) {
  if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
  event.preventDefault();
  const button = event.currentTarget.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button || button.disabled) return;
  event.currentTarget.requestSubmit(button);
}

export function AdminForm({
  mode,
  initial,
  onSubmit,
  pending,
  error,
  submitLabel,
  cancelHref,
  idleHint,
  aside,
  onDiscard,
  children,
}: {
  /** "create": Cancel and an always-on submit. "edit": Save only once something changed, and Discard. */
  mode: "create" | "edit";
  /** The values the inputs start with, by input name, to tell when something changed. */
  initial: FormValues;
  /** Resolves once saved; the saved values become the new starting point. */
  onSubmit: (values: FormValues) => Promise<unknown>;
  pending: boolean;
  /** A message that isn't about one field. */
  error?: string;
  submitLabel: string;
  cancelHref?: Route;
  /** Shown in the save bar of a new record before anything is typed, e.g. what's required. */
  idleHint?: string;
  /** Rendered beside the fields, from what's typed so far. */
  aside?: (values: FormValues) => ReactNode;
  /** Called on Discard, e.g. to clear the last save's errors (mutation.reset). */
  onDiscard?: () => void;
  children: ReactNode;
}) {
  const { values, setValues, track } = useLiveValues(initial);
  const [baseline, setBaseline] = useState(initial);
  const [resetKey, setResetKey] = useState(0);
  const saving = useRef(false);
  const dirty = differs(values, baseline);
  // A new record's form starts over once the page moves on to the record.
  const resetAfterLeaving = useResetAfterLeaving(() => {
    saving.current = false;
    setBaseline(initial);
    setValues(initial);
    setResetKey((key) => key + 1);
  });

  // After a save the page refreshes with what the server stored, which can
  // differ from what was typed (spaces trimmed, "08" stored as 8). Start over
  // from that, so the form shows it and nothing reads as changed.
  const initialKey = JSON.stringify(initial);
  const [seenInitial, setSeenInitial] = useState(initialKey);
  if (initialKey !== seenInitial) {
    setSeenInitial(initialKey);
    if (!dirty || mode === "create") {
      setBaseline(initial);
      setValues(initial);
      setResetKey((key) => key + 1);
    }
  }

  useEffect(() => {
    if (!dirty || mode === "create") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, mode]);

  return (
    <form
      onChange={track}
      onKeyDown={submitOnModEnter}
      onSubmit={async (event) => {
        event.preventDefault();
        // One save at a time. A new record stays locked after it's created,
        // while the page moves on to it (and is reset once it has).
        if (pending || saving.current) return;
        saving.current = true;
        const submitted = readValues(event.currentTarget);
        try {
          await onSubmit(submitted);
          setBaseline(submitted);
          if (mode === "edit") saving.current = false;
          else resetAfterLeaving();
        } catch {
          // The mutation holds the error; the form shows it.
          saving.current = false;
        }
      }}
    >
      <FormLayout aside={aside?.(values)}>
        {error ? (
          <div className="border-b border-line px-4 py-4">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        <Fragment key={resetKey}>{children}</Fragment>
        <SaveBar
          status={
            dirty ? (
              <>
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" />
                <span className="truncate">Unsaved changes</span>
              </>
            ) : (
              <span className="truncate">{mode === "edit" ? "No unsaved changes" : idleHint}</span>
            )
          }
        >
          {mode === "edit" && dirty ? (
            <Button
              variant="ghost"
              onClick={() => {
                setValues(baseline);
                setResetKey((key) => key + 1);
                onDiscard?.();
              }}
            >
              Discard
            </Button>
          ) : null}
          {mode === "create" && cancelHref ? (
            <ButtonLink variant="ghost" href={cancelHref}>
              Cancel
            </ButtonLink>
          ) : null}
          <Button type="submit" pending={pending} disabled={mode === "edit" && !dirty}>
            {submitLabel}
          </Button>
        </SaveBar>
      </FormLayout>
    </form>
  );
}

/** Fields on the left, the aside on the right (below on phones). */
export function FormLayout({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  if (!aside) return <div className="flex min-w-0 flex-col">{children}</div>;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col">{children}</div>
      <aside className="border-t border-line bg-surface/50 lg:border-t-0 lg:border-l">
        <div className="lg:sticky lg:top-12">{aside}</div>
      </aside>
    </div>
  );
}

/**
 * A group of fields with a one-line heading. Fields sit on a six-column
 * grid: give each a span, e.g. `sm:col-span-4` beside `sm:col-span-2`.
 */
export function FormGroup({
  title,
  description,
  step,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  /** Numbers the group, for forms filled in order (the upload). */
  step?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0 border-b border-line px-4 pt-5 pb-7", className)}>
      <legend className="contents">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          {step ? (
            <span className="tabular font-mono text-[11px] text-ink-muted">{String(step).padStart(2, "0")}</span>
          ) : null}
          <span className="text-sm font-medium text-ink">{title}</span>
          {description ? <span className="text-[13px] text-ink-muted">{description}</span> : null}
        </span>
      </legend>
      <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-6">{children}</div>
    </fieldset>
  );
}

/** The bar under the fields: a status on the left, buttons on the right. Sticks to the bottom while the form is on screen. */
export function SaveBar({ status, children }: { status?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto flex items-center gap-3 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur-md">
      <p role="status" className="flex min-w-0 items-center gap-2 text-xs text-ink-muted">
        {status}
      </p>
      <span className="ml-auto hidden items-center gap-1 text-[11px] text-ink-muted sm:inline-flex" aria-hidden>
        <Kbd>⌘</Kbd>
        <Kbd>↵</Kbd>
        <span className="ml-1">to save</span>
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-2">{children}</div>
    </div>
  );
}

/** A block of the aside with a small mono label. */
export function AsideSection({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-b border-line px-5 py-5 last:border-b-0", className)}>
      <h2 className="font-mono text-[11px] text-ink-muted">{label}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A framed card with crop marks: a preview of how the thing shows on the site. */
export function PreviewCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative border border-line bg-paper px-4 py-4", className)}>
      <Corners />
      {children}
    </div>
  );
}

/** The public URL a slug makes, with the slug part in ink. */
export function UrlPreview({ prefix, slug }: { prefix: string; slug: string }) {
  return (
    <p className="font-mono text-[11px] break-all text-ink-muted">
      {prefix}
      <span className="text-ink">{slug || "…"}</span>
    </p>
  );
}

/** Numbered next steps after saving. */
export function NextSteps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="grid gap-2.5">
      {steps.map((step, index) => (
        <li key={index} className="flex gap-3 text-[13px] leading-snug text-ink-soft">
          <span className="tabular mt-px font-mono text-[11px] text-ink-muted">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

/** One row of a checklist: ticks itself when done. */
export function CheckRow({ done, label, detail }: { done: boolean; label: string; detail?: ReactNode }) {
  return (
    <li className="flex min-w-0 gap-3">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center border transition-colors duration-200",
          done ? "border-ink bg-ink text-paper" : "border-line-strong",
        )}
      >
        <svg viewBox="0 0 12 12" className={cn("size-2.5 transition-opacity", done ? "opacity-100" : "opacity-0")}>
          <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </span>
      <span className="min-w-0">
        <span className={cn("block text-[13px]", done ? "text-ink" : "text-ink-soft")}>
          {label}
          <span className="sr-only">{done ? " (done)" : " (to do)"}</span>
        </span>
        {detail ? <span className="mt-0.5 block truncate text-xs text-ink-muted">{detail}</span> : null}
      </span>
    </li>
  );
}
