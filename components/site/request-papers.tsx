"use client";

import { ArrowRight, Check } from "@phosphor-icons/react";
import { useState, useSyncExternalStore } from "react";

import { Spinner } from "@/components/ui/spinner";
import { actionCallFailed } from "@/lib/action-errors";
import { requestPaper } from "@/lib/requests/actions";

type State = { status: "idle" | "pending" | "asked" } | { status: "error"; message: string };

const remembered = (subjectId: string, year: number) => `hh:requested:${subjectId}:${year}`;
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
 * The years a subject's question papers are missing, each with a one-click
 * "Request it" (no account, nothing personal). The years come with the
 * cached subject page; asking is a server action, so the page stays cached.
 * This browser remembers what it asked for, to say so after a reload.
 */
export function RequestPapers({ subjectId, years }: { subjectId: string; years: number[] }) {
  const [states, setStates] = useState<Record<number, State>>({});

  // What this browser asked before; nothing while prerendering (the page can't know).
  const askedBefore = useSyncExternalStore(
    subscribe,
    () => years.filter((year) => read(remembered(subjectId, year))).join(","),
    () => "",
  );

  async function ask(year: number) {
    setStates((current) => ({ ...current, [year]: { status: "pending" } }));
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
    setStates((current) => ({ ...current, [year]: next }));
  }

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
          const state: State =
            states[year] ?? (askedBefore.split(",").includes(String(year)) ? { status: "asked" } : { status: "idle" });
          return (
            <li key={year} data-missing-year={year}>
              <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 py-1">
                <span className="tabular font-mono text-[13px] text-ink">{year}</span>
                <span className="text-[13px] text-ink-muted">
                  {state.status === "asked" ? "Requested. We'll go hunting for it." : "Nobody's sent this one yet."}
                </span>
                {state.status === "asked" ? (
                  <Check size={14} aria-hidden className="text-success animate-fade" />
                ) : (
                  <button
                    type="button"
                    onClick={() => ask(year)}
                    disabled={state.status === "pending"}
                    aria-label={`Request the ${year} paper`}
                    className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-ink disabled:opacity-60"
                  >
                    {state.status === "pending" ? <Spinner /> : null}
                    <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
                      Request it
                    </span>
                    <ArrowRight
                      size={12}
                      aria-hidden
                      className="transition-transform duration-200 ease-out group-hover:translate-x-1"
                    />
                  </button>
                )}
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
