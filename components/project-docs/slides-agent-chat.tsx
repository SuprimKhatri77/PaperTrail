"use client";

import { ArrowCounterClockwise, ArrowUp, Check, Sparkle, Stop, X } from "@phosphor-icons/react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { demoFirstWord, demoStream } from "@/lib/project-docs/agent-demo";
import { layoutNames, type Slide, type SlideLayout } from "@/lib/project-docs/slides";
import {
  type Landed,
  landSlide,
  readBlock,
  type SlidesDemoMode,
  slidesDemoCommands,
  slidesDemoTurn,
  slidesReplyReader,
  undoReply,
} from "@/lib/project-docs/slides-demo";
import { cn } from "@/lib/utils";

import { Prose } from "./agent-chat";
import { useLatest } from "./undo";

/*
 * The Slides tool's agent, as a demo: a chat beside the deck, where the
 * agent's reply streams in and each slide goes into the deck as soon as it's
 * finished, selected so the student watches it land. The answers are canned
 * (slides-demo.ts); the reply format and the reading of it are the ones the
 * copy-a-prompt tier uses (slides-prompt.ts).
 */

type AgentMessage = {
  id: string;
  role: "agent";
  /** What it says, as it streams. */
  text: string;
  status: "thinking" | "writing" | "done" | "stopped";
  /** The slide coming in now. */
  writing: string | null;
  mode: SlidesDemoMode;
  /** Whether it writes slides, or only talks. */
  writes: boolean;
  /** The slides it wrote (or wrote notes on), by title, and where they landed, for Undo. */
  done: string[];
  landed: Landed[];
  /** The deck as it was when the reply started. */
  before: Slide[];
  undone: boolean;
};

type Message = { id: string; role: "user"; text: string } | AgentMessage;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function layoutName(layout: string) {
  return (layoutNames as Record<string, string>)[layout as SlideLayout]?.toLowerCase() ?? "slide";
}

export function SlidesAgentChat({
  slides,
  onSlides,
  onSelect,
  onClose,
  className,
}: {
  slides: Slide[];
  onSlides: (change: (slides: Slide[]) => Slide[]) => void;
  /** Shows this slide, as the agent puts it in. */
  onSelect: (id: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [running, setRunning] = useState(false);
  const latest = useLatest(slides);
  const stopped = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const ids = useId();
  const count = useRef(0);
  const [announce, setAnnounce] = useState("");

  // Kept at the newest line while it streams, unless the student has scrolled up to read.
  const pinned = useRef(true);
  useEffect(() => {
    const node = log.current;
    if (node && pinned.current) node.scrollTop = node.scrollHeight;
  });

  // A run stops when the panel goes (closed, the page left).
  useEffect(
    () => () => {
      stopped.current = true;
    },
    [],
  );

  function patch(id: string, change: (message: AgentMessage) => Partial<AgentMessage>) {
    setMessages((list) =>
      list.map((message) =>
        message.id === id && message.role === "agent" ? { ...message, ...change(message) } : message,
      ),
    );
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || running) return;
    const id = `${ids}-${count.current++}`;
    const before = latest.current;
    const turn = slidesDemoTurn(before, message);
    stopped.current = false;
    pinned.current = true;
    setDraft("");
    setRunning(true);
    setMessages((list) => [
      ...list,
      { id: `${id}-you`, role: "user", text: message },
      {
        id,
        role: "agent",
        text: "",
        status: "thinking",
        writing: null,
        mode: turn.mode,
        writes: turn.reply !== "",
        done: [],
        landed: [],
        before,
        undone: false,
      },
    ]);
    setAnnounce("The agent is thinking.");

    await wait(demoFirstWord());
    for (const piece of demoStream(turn.say)) {
      if (stopped.current) break;
      await wait(piece.wait);
      patch(id, (current) => ({ text: current.text + piece.text }));
    }

    if (turn.reply && !stopped.current) {
      patch(id, () => ({ status: "writing" }));
      const reader = slidesReplyReader();
      // The deck as the agent has left it so far; the state update places each slide on the deck as it is then.
      let working = latest.current;
      let landedCount = 0;
      const take = (blocks: string[]) => {
        for (const block of blocks) {
          const slide = readBlock(turn.mode, block, before);
          if (!slide) continue;
          const first = landedCount === 0;
          const result = landSlide(turn.mode, working, slide, first);
          if (!result) continue;
          landedCount += 1;
          working = result.slides;
          onSlides((current) => landSlide(turn.mode, current, slide, first)?.slides ?? current);
          onSelect(result.landed.id);
          const title = slide.title || "Untitled";
          setAnnounce(turn.mode === "notes" ? `Wrote notes on ${title}.` : `Added ${title}.`);
          patch(id, (current) => ({ landed: [...current.landed, result.landed], done: [...current.done, title] }));
        }
      };
      for (const piece of demoStream(turn.reply)) {
        if (stopped.current) break;
        await wait(piece.wait);
        if (stopped.current) break;
        take(reader.push(piece.text));
        const writing = reader.writing();
        patch(id, () => ({
          writing: writing
            ? turn.mode === "notes"
              ? `notes for ${writing.title || "a slide"}`
              : `a ${layoutName(writing.layout)} slide${writing.title ? `: ${writing.title}` : ""}`
            : null,
        }));
      }
      // Stopped: the slide it was in the middle of is dropped, as a cut-off provider stream would be.
      if (!stopped.current) take(reader.end());
    }

    const halted = stopped.current;
    patch(id, () => ({ status: halted ? "stopped" : "done", writing: null }));
    setAnnounce(halted ? "Stopped." : "The agent is done.");
    setRunning(false);
    input.current?.focus({ preventScroll: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void send(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  }

  return (
    <section aria-label="Agent" className={cn("flex min-h-0 min-w-0 flex-col bg-surface", className)}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        <Sparkle size={14} aria-hidden className="text-accent" />
        <h2 className="text-sm font-medium text-ink">Agent</h2>
        <Badge mono>demo</Badge>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the agent"
          className="-mr-2 ml-auto inline-flex h-8 items-center gap-1.5 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={14} aria-hidden /> <span className="hidden sm:inline">Close</span>
        </button>
      </header>

      <div
        ref={log}
        aria-label="Conversation"
        onScroll={(event) => {
          const node = event.currentTarget;
          pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5"
      >
        {messages.length === 0 ? (
          <div className="grid gap-3 text-sm leading-relaxed text-ink-soft">
            <p className="text-ink">I write the words on your slides, and you watch each one land in the deck.</p>
            <p>
              Tell me your topic, or pick a command below. The look stays your style, and Undo takes back what I wrote.
            </p>
            <p className="border-l-2 border-line-strong pl-3 text-xs text-ink-muted">
              A demo: no AI is called. The replies are written in advance for one seminar, on solar micro-grids in rural
              Nepal, and stream the way a real agent&rsquo;s would.
            </p>
          </div>
        ) : (
          <ol className="grid gap-5">
            {messages.map((message) =>
              message.role === "user" ? (
                <li key={message.id} className="flex justify-end">
                  <p className="max-w-[85%] bg-sunken px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                    {message.text}
                  </p>
                </li>
              ) : (
                <li key={message.id}>
                  <AgentReply
                    message={message}
                    onUndo={() => {
                      onSlides((current) => undoReply(message.mode, current, message.before, message.landed));
                      const back = message.mode === "replace" ? message.before[0] : undefined;
                      if (back) onSelect(back.id);
                      patch(message.id, () => ({ undone: true }));
                    }}
                  />
                </li>
              ),
            )}
          </ol>
        )}
      </div>

      <p role="status" className="sr-only">
        {announce}
      </p>

      <div className="shrink-0 border-t border-line px-4 pt-3 pb-4">
        {running ? null : (
          <ul
            aria-label="Commands"
            className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:thin]"
          >
            {slidesDemoCommands.map((command) => (
              <li key={command} className="shrink-0">
                <button
                  type="button"
                  onClick={() => void send(command)}
                  className="h-7 max-w-72 truncate border border-line px-2.5 text-xs text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken hover:text-ink"
                >
                  {command}
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={submit}
          className="flex items-end gap-2 border border-line-strong bg-surface p-2 focus-within:border-ink/50"
        >
          <label htmlFor={`${ids}-message`} className="sr-only">
            Message the agent
          </label>
          <textarea
            id={`${ids}-message`}
            ref={input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Tell it your topic, or ask for a change…"
            className="max-h-40 min-h-7 flex-1 resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-ink outline-none [field-sizing:content] placeholder:text-ink-faint"
          />
          {running ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                stopped.current = true;
              }}
              aria-label="Stop"
              className="w-7 shrink-0 px-0"
            >
              <Stop size={14} weight="fill" aria-hidden />
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={!draft.trim()} aria-label="Send" className="w-7 shrink-0 px-0">
              <ArrowUp size={14} aria-hidden />
            </Button>
          )}
        </form>
      </div>
    </section>
  );
}

function AgentReply({ message, onUndo }: { message: AgentMessage; onUndo: () => void }) {
  const { status, done, undone, mode } = message;
  const finished = status === "done" || status === "stopped";
  // While it writes, the last few.
  const shown = finished ? [] : done.slice(-4);

  return (
    <div className="grid gap-3 text-sm leading-relaxed text-ink">
      <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
        <Sparkle size={12} aria-hidden className="text-accent" /> Agent
      </div>
      {status === "thinking" && !message.text ? (
        <p className="flex items-center gap-2 text-ink-muted">
          <span aria-hidden className="skeleton h-3 w-24" /> Reading your slides…
        </p>
      ) : (
        <Prose text={message.text} />
      )}

      {shown.length > 0 || message.writing ? (
        <div className="grid gap-1.5 border-l-2 border-line pl-3">
          {done.length > shown.length ? (
            <p className="font-mono text-[11px] text-ink-muted">{done.length - shown.length} done</p>
          ) : null}
          {shown.length > 0 ? (
            <ul className="grid gap-0.5">
              {shown.map((title, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the list only grows at its end.
                <li key={index} className="flex min-w-0 items-center gap-2 text-xs text-ink-soft">
                  <Check size={12} aria-hidden className="shrink-0 text-success" />
                  <span className="truncate">{title}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {message.writing ? (
            <p className="flex min-w-0 items-center gap-2 text-xs text-ink">
              <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" />
              <span className="truncate">Writing {message.writing}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {finished && message.writes && !undone ? <p className="text-sm text-ink-soft">{summary(message)}</p> : null}

      {finished && done.length > 0 ? (
        undone ? (
          <p className="text-xs text-ink-muted">
            {mode === "replace"
              ? "Undone: your slides are back as they were."
              : mode === "insert"
                ? "Undone: that slide is gone."
                : "Undone: the notes I wrote are gone (any you changed since stay)."}
          </p>
        ) : (
          <Button variant="secondary" size="sm" onClick={onUndo} className="w-fit">
            <ArrowCounterClockwise size={14} aria-hidden /> Undo
          </Button>
        )
      ) : null}
    </div>
  );
}

/** What a finished reply did, in a line. */
function summary({ status, done, mode }: AgentMessage) {
  const count = `${done.length} ${done.length === 1 ? "slide" : "slides"}`;
  const what = mode === "notes" ? `notes on ${count}` : count;
  if (status === "stopped")
    return done.length > 0 ? `Stopped. The ${what} I'd finished stay in.` : "Stopped before I'd finished a slide.";
  if (done.length === 0) return "Every slide already had notes of your own, so I left them alone.";
  return `${mode === "insert" ? "Added" : "Wrote"} ${what}. Read them through and make them yours.`;
}
