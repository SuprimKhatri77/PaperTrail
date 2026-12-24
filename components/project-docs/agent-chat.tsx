"use client";

import { ArrowCounterClockwise, ArrowUp, Check, Sparkle, Stop, X } from "@phosphor-icons/react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { drawFills, type Fill, fillText, matchReply, partAnchor, replyReader } from "@/lib/project-docs/agent";
import { demoCommands, demoFirstWord, demoStream, demoTurn, label } from "@/lib/project-docs/agent-demo";
import type { ProjectDoc } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

import { drawSkeleton } from "./draw-diagram";
import { useLatest } from "./undo";

/*
 * The agent on the site, as a demo: a chat beside the pages, where the agent's reply streams in and each part it
 * finishes fills the draft straight away, so the pages fill as it writes. The answers are canned (agent-demo.ts);
 * the reading of the stream and the filling are the real ones a provider's agent would use (agent.ts).
 */

type Done = { key: string; label: string; anchor: string };

type AgentMessage = {
  id: string;
  role: "agent";
  /** What it says, as it streams. */
  text: string;
  status: "thinking" | "writing" | "done" | "stopped";
  /** The part coming in now, and what has come of it. */
  writing: { label: string; body: string } | null;
  done: Done[];
  /** What it wrote, for Undo. */
  fills: Fill[];
  /** Parts with the student's own text, left alone. */
  kept: string[];
  skipped: string[];
  undone: { kept: number } | null;
};

type Message = { id: string; role: "user"; text: string } | AgentMessage;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function AgentChat({
  doc,
  onApply,
  onRevert,
  onFollow,
  onClose,
  className,
}: {
  doc: ProjectDoc;
  /** Puts these parts in the draft as it is now. */
  onApply: (fills: Fill[]) => void;
  /** Takes back what these fills wrote; returns how many parts were kept because the student changed them since. */
  onRevert: (fills: Fill[]) => number;
  /** Brings this place in the pages into sight (`reveal` too when the student picks it). */
  onFollow: (anchor: string, reveal?: boolean) => void;
  onClose: () => void;
  className?: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [running, setRunning] = useState(false);
  const latest = useLatest(doc);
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

  // A run stops when the panel goes (another draft opened, the page left).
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
        done: [],
        fills: [],
        kept: [],
        skipped: [],
        undone: null,
      },
    ]);
    setAnnounce("The agent is thinking.");
    const turn = demoTurn(latest.current, message);

    await wait(demoFirstWord());
    for (const piece of demoStream(turn.say)) {
      if (stopped.current) break;
      await wait(piece.wait);
      patch(id, (current) => ({ text: current.text + piece.text }));
    }

    if (turn.reply && !stopped.current) {
      patch(id, () => ({ status: "writing" }));
      const reader = replyReader();
      const take = async (finished: string[]) => {
        for (const part of finished) {
          for (const found of matchReply(latest.current, part).fills) {
            if (found.state === "same") continue;
            const name = label(found.part);
            if (found.state === "replaces" && !turn.overwrite) {
              patch(id, (current) => ({ kept: [...current.kept, name] }));
              continue;
            }
            // A diagram is drawn before it goes in, as a pasted one is.
            const {
              fills: [fill],
            } = await drawFills([found], drawSkeleton);
            if (!fill) {
              toast.error(`Couldn't draw ${name}`, { description: "Draw it on the canvas instead." });
              continue;
            }
            const now = latest.current;
            onApply([fill]);
            const anchor = partAnchor(now, fill.part);
            onFollow(anchor);
            setAnnounce(`Filled ${name}.`);
            patch(id, (current) => ({
              fills: [...current.fills, fill],
              done: [...current.done, { key: fill.part.key, label: name, anchor }],
            }));
          }
        }
      };
      for (const piece of demoStream(turn.reply)) {
        if (stopped.current) break;
        await wait(piece.wait);
        if (stopped.current) break;
        await take(reader.push(piece.text));
        const writing = reader.writing();
        patch(id, () => ({ writing: writing ? { label: writingLabel(writing.marker), body: writing.body } : null }));
      }
      // Stopped: the part it was in the middle of is dropped, as a cut-off provider stream would be.
      if (!stopped.current) await take(reader.end());
    }

    const halted = stopped.current;
    patch(id, () => ({ status: halted ? "stopped" : "done", writing: null, skipped: turn.skipped }));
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
    <section aria-label="Agent" className={cn("flex min-h-0 min-w-0 flex-col", className)}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        <Sparkle size={14} aria-hidden className="text-accent" />
        <h2 className="text-sm font-medium text-ink">Agent</h2>
        <Badge mono>demo</Badge>
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to the form"
          className="-mr-2 ml-auto inline-flex h-8 items-center gap-1.5 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={14} aria-hidden /> <span className="hidden sm:inline">Back to the form</span>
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
            <p className="text-ink">
              I write a first draft into this {doc.kind === "internship" ? "internship report" : doc.kind}&rsquo;s
              outline, and you watch it land in the pages.
            </p>
            <p>
              Tell me about your project, or pick a command below. Anything you&rsquo;ve written yourself stays as it
              is, and Undo takes back what I wrote.
            </p>
            <p className="border-l-2 border-line-strong pl-3 text-xs text-ink-muted">
              A demo: no AI is called. The replies are written in advance for one project, a hospital queue system, and
              stream the way a real agent&rsquo;s would.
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
                    onReveal={(anchor) => onFollow(anchor, true)}
                    onUndo={() => {
                      const kept = onRevert(message.fills);
                      patch(message.id, () => ({ undone: { kept } }));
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
            {demoCommands.map((command) => (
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
            placeholder="Tell it about your project, or ask for a part…"
            className="max-h-40 min-h-7 flex-1 resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-ink outline-none [field-sizing:content] placeholder:text-ink-muted"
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

/** "1.2 Problem Statement" as the stream names it; the front parts by name. */
function writingLabel(marker: string) {
  return /^(title|abstract|acknowledgements?|abbreviations)$/i.test(marker) ? `the ${marker.toLowerCase()}` : marker;
}

function AgentReply({
  message,
  onReveal,
  onUndo,
}: {
  message: AgentMessage;
  onReveal: (anchor: string) => void;
  onUndo: () => void;
}) {
  const { status, done, kept, skipped, undone, fills } = message;
  const [showAll, setShowAll] = useState(false);
  const finished = status === "done" || status === "stopped";
  // While it writes, the last few; after, all of them on request.
  const shown = finished ? (showAll ? done : []) : done.slice(-4);
  const placeholders = fills
    .map((fill) => fillText(fill.value))
    .join("\n")
    .match(/\[[^\]\n\d][^\]\n]{1,80}\]/g)?.length;

  return (
    <div className="grid gap-3 text-sm leading-relaxed text-ink">
      <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
        <Sparkle size={12} aria-hidden className="text-accent" /> Agent
      </div>
      {status === "thinking" && !message.text ? (
        <p className="flex items-center gap-2 text-ink-muted">
          <span aria-hidden className="skeleton h-3 w-24" /> Reading your outline…
        </p>
      ) : (
        <Prose text={message.text} />
      )}

      {done.length > 0 || message.writing ? (
        <div className="grid gap-1.5 border-l-2 border-line pl-3">
          {!finished && done.length > shown.length ? (
            <p className="font-mono text-[11px] text-ink-muted">
              {done.length - shown.length} {done.length - shown.length === 1 ? "part" : "parts"} filled
            </p>
          ) : null}
          {finished ? (
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              aria-expanded={showAll}
              className="w-fit text-left text-xs text-ink-soft underline decoration-dotted underline-offset-4 hover:text-ink"
            >
              {undone ? "Wrote" : "Filled"} {done.length} {done.length === 1 ? "part" : "parts"}
              {showAll ? "" : ": show them"}
            </button>
          ) : null}
          {shown.length > 0 ? (
            <ul className="grid gap-0.5">
              {shown.map((part) => (
                <li key={part.key}>
                  <button
                    type="button"
                    onClick={() => onReveal(part.anchor)}
                    className="flex w-full min-w-0 items-center gap-2 text-left text-xs text-ink-soft hover:text-ink"
                  >
                    <Check size={12} aria-hidden className="shrink-0 text-success" />
                    <span className="truncate">{part.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {message.writing ? (
            <div className="grid gap-1">
              <p className="flex items-center gap-2 text-xs text-ink">
                <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" />
                Writing {message.writing.label}
              </p>
              <p className="line-clamp-3 text-xs text-ink-muted [overflow-wrap:anywhere]">
                {tail(message.writing.body)}
                <span aria-hidden className="ml-0.5 inline-block h-3 w-px translate-y-0.5 animate-pulse bg-ink" />
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {finished && message.text && !undone ? (
        <Summary
          stopped={status === "stopped"}
          filled={done.length}
          kept={kept}
          skipped={skipped}
          placeholders={placeholders ?? 0}
        />
      ) : null}

      {finished && fills.length > 0 ? (
        undone ? (
          <p className="text-xs text-ink-muted">
            Undone: put back what was there before.
            {undone.kept > 0
              ? ` ${undone.kept} ${undone.kept === 1 ? "part you'd changed since stays" : "parts you'd changed since stay"} as you left ${undone.kept === 1 ? "it" : "them"}.`
              : ""}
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

function Summary({
  stopped,
  filled,
  kept,
  skipped,
  placeholders,
}: {
  stopped: boolean;
  filled: number;
  kept: string[];
  skipped: string[];
  placeholders: number;
}) {
  if (filled === 0 && kept.length === 0 && !stopped) return null;
  const lines: string[] = [];
  if (stopped)
    lines.push(
      filled
        ? `Stopped. The ${filled} ${filled === 1 ? "part" : "parts"} I'd finished stay in.`
        : "Stopped before I'd finished a part.",
    );
  if (kept.length > 0) lines.push(`Left ${kept.length} with your own text alone: ${listed(kept)}.`);
  if (skipped.length > 0)
    lines.push(`No text in this demo for ${listed(skipped)}: write ${skipped.length === 1 ? "it" : "them"} yourself.`);
  if (placeholders > 0)
    lines.push(`Replace the ${placeholders} [placeholders] in square brackets with your own facts.`);
  if (filled > 0) lines.push("Read it through and make it yours: you know the project, I don't.");
  return (
    <div className="grid gap-1.5 text-sm text-ink-soft">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

/** The agent's words: a line is a paragraph, "- " lines a list. */
export function Prose({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const list = /^\s*-\s/.test(line);
    const last = blocks.at(-1);
    if (list && last?.list) last.lines.push(line.replace(/^\s*-\s/, ""));
    else blocks.push({ list, lines: [list ? line.replace(/^\s*-\s/, "") : line] });
  }
  return (
    <div className="grid gap-2">
      {blocks.map((block, index) =>
        block.list ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the text only grows at its end, so the index is stable.
          <ul key={index} className="grid list-disc gap-0.5 pl-5 marker:text-ink-faint">
            {block.lines.map((line, at) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: as above.
              <li key={at}>{line}</li>
            ))}
          </ul>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above.
          <p key={index}>{block.lines[0]}</p>
        ),
      )}
    </div>
  );
}

/** The last bit of a part's text, as one line, markup out. */
function tail(body: string) {
  const flat = body.replace(/\*+/g, "").replace(/\s+/g, " ").trim();
  return flat.length > 220 ? `…${flat.slice(-220)}` : flat;
}

function listed(items: string[], shown = 5) {
  return items.length > shown
    ? `${items.slice(0, shown).join(", ")} and ${items.length - shown} more`
    : items.join(", ");
}
