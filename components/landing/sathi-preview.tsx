"use client";

import { ArrowUp, Check, Sparkle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { AppWindow } from "./previews";

/*
 * The AI helper, playing on the landing: a chat with the sathi on the left,
 * the report on the right. The student sends the project's name, the sathi
 * says it's on it and works through the chapter step by step, and the page
 * fills in as each step runs. One clock drives it all (ms since it started),
 * so every part is worked out from the time and nothing drifts. It plays
 * while on screen, holds the finished page, then starts over; with reduced
 * motion it shows the finished page. Decorative (AppWindow is aria-hidden):
 * the section says the same in words.
 */

const ask = "Our project is Campus Lost and Found, BCA at Pokhara University";
const reply = "Nice one. Let me cook chapter 1 for you.";
const finished = "Done. Read it through and make it yours: you're the one defending it.";
const problem =
  "Students lose phones, ID cards and notebooks on campus every week, and a notice board is the only way to find them again.";
const objectives = [
  "To report lost and found items in one place",
  "To match items by where and when they were lost",
  "To tell the owner as soon as there is a match",
];

/** When each part starts (ms from the start of the loop). */
const at = {
  typed: 1900,
  sent: 2200,
  reply: 3000,
  steps: [3700, 5200, 6700],
  done: 8200,
  finished: 8500,
  restart: 14_000,
};

/** How much of `text` shows at `ms`, streaming from `from` at `perChar` ms a character. */
function stream(text: string, ms: number, from: number, perChar: number) {
  return text.slice(0, Math.max(0, Math.floor((ms - from) / perChar)));
}

function useClock() {
  const [ms, setMs] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer = 0;
    let started = 0;
    let shown = 0;
    const tick = () => {
      let now = performance.now() - started;
      if (now >= at.restart) {
        started = performance.now();
        now = 0;
      }
      shown = now;
      setMs(now);
    };
    // Plays only while on screen, carrying on from where it stopped.
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (!entry?.isIntersecting) return;
      // Reduced motion: the finished page, nothing moving.
      if (still) return setMs(at.restart - 1);
      started = performance.now() - shown;
      timer = window.setInterval(tick, 50);
    });
    if (host.current) observer.observe(host.current);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, []);
  return { ms, host };
}

/** A round bullet, centred on the first line of the text beside it. */
function Dot() {
  return (
    <span aria-hidden className="flex h-[1.6em] shrink-0 items-center">
      <span className="size-[5px] rounded-full bg-current" />
    </span>
  );
}

export function SathiPreview() {
  const { ms, host } = useClock();
  const typing = ms < at.sent;
  const steps = [
    { label: "Writing the problem statement", from: at.steps[0], to: at.steps[1] },
    { label: "Setting the objectives", from: at.steps[1], to: at.steps[2] },
    { label: "Drawing the use case diagram", from: at.steps[2], to: at.done },
  ];
  const draw = Math.min(1, Math.max(0, (ms - at.steps[2]) / (at.done - at.steps[2] - 200)));

  return (
    <div ref={host}>
      <AppWindow path="/tools/project-docs">
        <div className="grid md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          {/* The chat */}
          <div className="flex h-[23rem] flex-col border-b border-line md:h-auto md:min-h-[25rem] md:border-r md:border-b-0">
            <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line px-4 text-[11px] font-medium">
              <Sparkle size={12} weight="fill" /> Sathi
              <span className="ml-auto font-mono text-[10px] font-normal text-ink-muted">Write with AI</span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden p-4 text-[11.5px] leading-[1.6]">
              {ms >= at.sent ? <p className="max-w-[85%] self-end bg-ink px-3 py-2 text-paper">{ask}</p> : null}
              {ms >= at.sent + 300 && ms < at.reply ? (
                <span className="flex gap-1 self-start bg-sunken px-3 py-2.5">
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="size-1.5 animate-pulse rounded-full bg-ink-muted"
                      style={{ animationDelay: `${dot * 150}ms` }}
                    />
                  ))}
                </span>
              ) : null}
              {ms >= at.reply ? (
                <div className="grid max-w-[90%] gap-2 self-start border border-line bg-surface px-3 py-2 text-ink-soft">
                  <p className="text-ink">{stream(reply, ms, at.reply, 18)}</p>
                  <ul className="grid gap-1">
                    {steps.map((step) =>
                      ms >= step.from ? (
                        <li
                          key={step.label}
                          className={cn("flex items-center gap-2", ms >= step.to ? "text-ink" : "text-ink-muted")}
                        >
                          <span className="flex size-3.5 shrink-0 items-center justify-center">
                            {ms >= step.to ? (
                              <Check size={11} weight="bold" />
                            ) : (
                              <span className="size-3 animate-spin rounded-full border border-line-strong border-t-ink" />
                            )}
                          </span>
                          {step.label}
                          {ms >= step.to ? null : "…"}
                        </li>
                      ) : null,
                    )}
                  </ul>
                  {ms >= at.finished ? <p className="text-ink">{stream(finished, ms, at.finished, 14)}</p> : null}
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-line p-3">
              <span className="flex min-h-7 min-w-0 flex-1 items-center text-[11.5px]">
                {typing ? (
                  <>
                    <span className="truncate">{ask.slice(0, Math.floor((ms / at.typed) * ask.length))}</span>
                    <span className="ml-px h-3.5 w-px shrink-0 animate-pulse bg-ink" />
                  </>
                ) : (
                  <span className="text-ink-muted">Tell the sathi about your project…</span>
                )}
              </span>
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
                  ms >= at.typed - 400 && typing ? "bg-ink text-paper" : "bg-sunken text-ink-muted",
                )}
              >
                <ArrowUp size={13} weight="bold" />
              </span>
            </div>
          </div>

          {/* The report, filling in */}
          <div className="bg-sunken/40 p-4 sm:p-6">
            <div className="mx-auto grid max-w-md gap-3 border border-line bg-paper p-5 shadow-sm">
              <span className="font-mono text-[10px] text-ink-muted">Chapter 1 · Introduction</span>
              <div className="grid gap-1">
                <span className={cn("text-[12px] font-semibold", ms < at.steps[0] && "text-ink-muted/50")}>
                  1.1 Problem statement
                </span>
                <p className="min-h-[3.2em] text-[11px] leading-[1.6] text-ink-soft">
                  {stream(problem, ms, at.steps[0] + 200, 10)}
                </p>
              </div>
              <div className="grid gap-1">
                <span className={cn("text-[12px] font-semibold", ms < at.steps[1] && "text-ink-muted/50")}>
                  1.2 Objectives
                </span>
                <ul className="grid min-h-[4.8em] gap-0.5 text-[11px] leading-[1.6] text-ink-soft">
                  {objectives.map((objective, index) => {
                    const from = at.steps[1] + 200 + index * 450;
                    return ms >= from ? (
                      <li key={objective} className="flex gap-2">
                        <Dot />
                        {stream(objective, ms, from, 9)}
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
              <figure className="grid justify-items-center gap-1">
                <UseCaseSketch draw={draw} />
                <figcaption
                  className={cn("text-[10px] text-ink-muted transition-opacity duration-300", draw < 1 && "opacity-0")}
                >
                  Figure 1.1: Use case diagram
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </AppWindow>
    </div>
  );
}

/** A small use case diagram that draws itself as `draw` goes from 0 to 1: the actor, then the lines, then the cases. */
function UseCaseSketch({ draw }: { draw: number }) {
  const cases = ["Report an item", "Search found items", "Get notified"];
  /** Each part draws in its own share of the time. */
  const part = (from: number, to: number) => {
    const done = Math.min(1, Math.max(0, (draw - from) / (to - from)));
    return { strokeDasharray: 1, strokeDashoffset: 1 - done, opacity: done > 0 ? 1 : 0 };
  };
  return (
    <svg viewBox="0 0 260 96" className="h-24 w-full max-w-[17rem] text-ink" fill="none" stroke="currentColor">
      <g strokeWidth="1.2" style={part(0, 0.3)}>
        <circle cx="22" cy="30" r="6" pathLength={1} />
        <path d="M22 36v20M10 44h24M22 56l-9 14M22 56l9 14" pathLength={1} />
      </g>
      {cases.map((label, index) => (
        <g key={label} strokeWidth="1.2">
          <path
            d={`M36 46 L118 ${18 + index * 30}`}
            pathLength={1}
            className="text-line-strong"
            style={part(0.3 + index * 0.1, 0.5 + index * 0.1)}
          />
          <ellipse
            cx="180"
            cy={18 + index * 30}
            rx="62"
            ry="12"
            pathLength={1}
            style={part(0.4 + index * 0.15, 0.7 + index * 0.1)}
          />
          <text
            x="180"
            y={21.5 + index * 30}
            textAnchor="middle"
            fill="currentColor"
            stroke="none"
            className="text-[9.5px] transition-opacity duration-300"
            style={{ opacity: draw >= 0.75 + index * 0.1 ? 1 : 0 }}
          >
            {label}
          </text>
        </g>
      ))}
    </svg>
  );
}
