"use client";

import { ArrowRight, Check } from "@phosphor-icons/react";
import { useState, useSyncExternalStore } from "react";

import { EmptyState } from "@/components/ui/table";
import { Spinner } from "@/components/ui/spinner";
import { actionCallFailed } from "@/lib/action-errors";
import { requestPaper } from "@/lib/requests/actions";

type State = { status: "idle" | "pending" | "asked" } | { status: "error"; message: string };

/** A year, or null for any paper of a subject that has none yet. */
type Asked = number | null;

const remembered = (subjectId: string, year: Asked) => `hh:requested:${subjectId}:${year ?? "any"}`;
const changed = "hh:requested";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changed, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changed, onChange);
  };
}

function read(key: string) {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    // Storage blocked: nothing remembered.
    return false;
  }
}

/**
 * Asking for papers of a subject (each year, or any year), one click each.
 * Asking is a server action, so the cached page stays cached. This browser
 * remembers what it asked for, to say so after a reload.
 */
function useRequests(subjectId: string, asks: Asked[]) {
  const [states, setStates] = useState<Record<string, State>>({});

  // What this browser asked before; nothing while prerendering (the page can't know).
  const askedBefore = useSyncExternalStore(
    subscribe,
    () =>
      asks
        .filter((year) => read(remembered(subjectId, year)))
        .map(String)
        .join(","),
    () => "",
  );

  async function ask(year: Asked) {
    setStates((current) => ({ ...current, [String(year)]: { status: "pending" } }));
    let next: State;
    try {
      const result = await requestPaper({ subjectId, year });
      next = result.ok ? { status: "asked" } : { status: "error", message: result.error };
    } catch (error) {
      next = {
        status: "error",
        message: actionCallFailed(error, "Couldn't send that. Check your connection and try again."),
      };
    }
    if (next.status === "asked") {
      try {
        localStorage.setItem(remembered(subjectId, year), "1");
        window.dispatchEvent(new Event(changed));
      } catch {
        // Not remembered after a reload; the server still counted it once.
      }
    }
    setStates((current) => ({ ...current, [String(year)]: next }));
  }

  const stateOf = (year: Asked): State =>
    states[String(year)] ?? (askedBefore.split(",").includes(String(year)) ? { status: "asked" } : { status: "idle" });

  return { stateOf, ask };
}

/** "Request it →", or a check once asked. */
function RequestButton({
  state,
  label,
  onClick,
  children,
}: {
  state: State;
  label: string;
  onClick: () => void;
  children: string;
}) {
  if (state.status === "asked") return <Check size={14} aria-hidden className="text-success animate-fade" />;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state.status === "pending"}
      aria-label={label}
      className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-ink disabled:opacity-60"
    >
      {state.status === "pending" ? <Spinner /> : null}
      <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
        {children}
      </span>
      <ArrowRight
        size={12}
        aria-hidden
        className="transition-transform duration-200 ease-out group-hover:translate-x-1"
      />
    </button>
  );
}

/**
 * The years a subject's question papers are missing, each with a one-click
 * "Request it" (no account, nothing personal). The years come with the
 * cached subject page.
 */
export function RequestPapers({ subjectId, years }: { subjectId: string; years: number[] }) {
  const { stateOf, ask } = useRequests(subjectId, years);

  return (
    <section id="missing-years" aria-labelledby="missing-years-title" className="scroll-mt-28">
      <h2 id="missing-years-title" className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink-muted">
        Still missing
        <span className="text-[11px]">
          · {years.length} {years.length === 1 ? "year" : "years"}
        </span>
      </h2>
      <ul className="lp-tree grid [--tree-mid:1.125rem]">
        {years.map((year) => {
          const state = stateOf(year);
          return (
            <li key={year} data-missing-year={year}>
              <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 py-1">
                <span className="tabular font-mono text-[13px] text-ink">{year}</span>
                <span className="text-[13px] text-ink-muted">
                  {state.status === "asked" ? "Requested. We'll go hunting for it." : "Nobody's sent this one yet."}
                </span>
                <RequestButton state={state} label={`Request the ${year} paper`} onClick={() => ask(year)}>
                  Request it
                </RequestButton>
              </div>
              {state.status === "error" ? (
                <p role="alert" className="pb-1.5 text-xs text-danger">
                  {state.message}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * A subject with no question papers: one "Request papers" for any year,
 * counted once per visitor. Which years were examined isn't known (no first
 * paper to start from), so it doesn't guess.
 */
export function RequestAnyPaper({ subjectId }: { subjectId: string }) {
  const { stateOf, ask } = useRequests(subjectId, [null]);
  const state = stateOf(null);

  return (
    <div id="request-papers" data-asked={state.status === "asked" || undefined}>
      <EmptyState
        title="No question papers yet"
        description={
          state.status === "asked"
            ? "Requested. We'll go hunting for this subject's papers."
            : "Nobody's sent a paper for this subject yet."
        }
        action={
          <div className="grid justify-items-center gap-1.5">
            <RequestButton state={state} label="Request papers for this subject" onClick={() => ask(null)}>
              Request papers
            </RequestButton>
            {state.status === "error" ? (
              <p role="alert" className="text-xs text-danger">
                {state.message}
              </p>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
