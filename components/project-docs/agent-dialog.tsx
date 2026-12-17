"use client";

import { Check, Copy, Sparkle, X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { type ReactNode, useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Tip } from "@/components/ui/tooltip";
import { agentPrompt, type Fill, matchReply } from "@/lib/project-docs/agent";
import { plainText } from "@/lib/project-docs/markup";
import type { ProjectDoc } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

/*
 * Writing with the student's own AI agent: copy a prompt made from this
 * draft's outline, paste the agent's reply, see what it fills and what it
 * would replace, and fill it in (agent.ts has the format).
 */

const iconBelowLg = "max-lg:w-7 max-lg:px-0";

export function AgentDialog({ doc, onFill }: { doc: ProjectDoc; onFill: (fills: Fill[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Tip label="Write a first draft with your own AI agent" side="bottom">
        <Dialog.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="Write with AI" className={iconBelowLg}>
            <Sparkle size={14} aria-hidden /> <span className="hidden lg:inline">Write with AI</span>
          </Button>
        </Dialog.Trigger>
      </Tip>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[92dvh] w-[min(94vw,640px)] -translate-x-1/2 -translate-y-1/2 flex-col border border-line-strong bg-surface shadow-float animate-fade">
          <Corners />
          {/* Mounted while open only: each opening starts with an empty box and today's outline. */}
          {open ? (
            <AgentSteps
              doc={doc}
              onFill={(fills) => {
                onFill(fills);
                setOpen(false);
              }}
            />
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AgentSteps({ doc, onFill }: { doc: ProjectDoc; onFill: (fills: Fill[]) => void }) {
  const prompt = useMemo(() => agentPrompt(doc), [doc]);
  const [copied, setCopied] = useState(false);
  const [showing, setShowing] = useState(false);
  const [reply, setReply] = useState("");
  /** Parts with the student's own text that they ticked to replace, by part key. */
  const [replacing, setReplacing] = useState<ReadonlySet<string>>(new Set());
  const matched = useMemo(() => (reply.trim() ? matchReply(doc, reply) : null), [doc, reply]);
  const ids = useId();

  const fresh = matched?.fills.filter((fill) => fill.state === "new") ?? [];
  const mine = matched?.fills.filter((fill) => fill.state === "replaces") ?? [];
  const chosen = [...fresh, ...mine.filter((fill) => replacing.has(fill.part.key))];
  const continues = /^[\s>#*_]*@@\s*continue\b/im.test(reply);
  /** Most of the reply fits nothing here: written for another document's outline. */
  const elsewhere = matched !== null && matched.unplaced.length > matched.fills.length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Couldn't copy the prompt", { description: "Open “See the prompt” and copy it from there." });
    }
  }

  return (
    <>
      <div className="flex items-start gap-3 border-b border-line px-6 pt-6 pb-4">
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-lg font-medium tracking-[-0.01em]">Write it with your AI agent</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm leading-relaxed text-ink-soft">
            Your agent writes a first draft of every part, in this {doc.kind}&rsquo;s outline. Read it through and make
            it yours: you know the project, it doesn&rsquo;t.
          </Dialog.Description>
        </div>
        <Dialog.Close
          aria-label="Close"
          className="-mt-1 -mr-2 inline-flex size-8 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={16} />
        </Dialog.Close>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <ol className="grid gap-6">
          <li className="grid gap-2">
            <h3 className="text-sm font-medium text-ink">1. Copy the prompt</h3>
            <p className="text-sm leading-relaxed text-ink-soft">
              Paste it into ChatGPT, Claude or Gemini, then tell the agent about your project: what it is, who uses it,
              what it does and how it&rsquo;s built. The prompt has no names or college in it.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={copy} className="w-fit">
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                {copied ? "Copied" : "Copy prompt"}
              </Button>
              <button
                type="button"
                aria-expanded={showing}
                onClick={() => setShowing(!showing)}
                className="text-xs text-ink-muted underline underline-offset-4 hover:text-ink"
              >
                {showing ? "Hide the prompt" : "See the prompt"}
              </button>
            </div>
            {showing ? (
              <pre className="max-h-56 overflow-auto border border-line bg-sunken p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-soft">
                {prompt}
              </pre>
            ) : null}
          </li>

          <li className="grid gap-2">
            <label htmlFor={`${ids}-reply`} className="text-sm font-medium text-ink">
              2. Paste its reply
            </label>
            <p className="text-sm leading-relaxed text-ink-soft">
              Copy the code block it writes and paste it here. If it stops with &ldquo;@@ continue&rdquo;, tell it
              &ldquo;continue&rdquo; and paste the next block under this one.
            </p>
            <Textarea
              id={`${ids}-reply`}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              spellCheck={false}
              placeholder="@@ title …"
              className="max-h-56 min-h-28 font-mono text-xs"
            />
          </li>
        </ol>

        {matched ? (
          <section
            aria-label="What it fills"
            className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-4 text-sm"
          >
            {matched.fills.length === 0 ? (
              <p className="text-ink-soft">
                Nothing to fill in yet: the parts start with lines like &ldquo;@@ 1 Introduction&rdquo;. Paste the
                agent&rsquo;s code block as it wrote it.
              </p>
            ) : (
              <p className="text-ink">
                {fresh.length > 0
                  ? `Fills ${fresh.length} empty ${fresh.length === 1 ? "part" : "parts"}.`
                  : "Every part it wrote already has your own text."}
                {mine.length > 0 ? ` ${mine.length} more ${mine.length === 1 ? "has" : "have"} your own text:` : ""}
              </p>
            )}
            {mine.length > 0 ? (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
                {mine.map((fill) => (
                  <li key={fill.part.key}>
                    <label className="flex min-w-0 cursor-pointer items-center gap-2 text-ink-soft">
                      <input
                        type="checkbox"
                        checked={replacing.has(fill.part.key)}
                        onChange={(event) =>
                          setReplacing((current) => {
                            const next = new Set(current);
                            if (event.target.checked) next.add(fill.part.key);
                            else next.delete(fill.part.key);
                            return next;
                          })
                        }
                        className="size-3.5 cursor-pointer accent-ink"
                      />
                      <span className="shrink-0">Replace my {partName(fill)}</span>
                      {typeof fill.current === "string" ? (
                        <span className="min-w-0 truncate text-xs text-ink-muted">
                          &ldquo;{plainText(fill.current.replace(/\s+/g, " ").trim())}&rdquo;
                        </span>
                      ) : null}
                    </label>
                  </li>
                ))}
              </ul>
            ) : null}
            {elsewhere ? (
              <Note tone="warn">
                Most of it isn&rsquo;t in this {doc.kind}&rsquo;s outline: was the prompt copied for another document or
                format? Copy the prompt from here again and give it to your agent. Left out: {listed(matched.unplaced)}.
              </Note>
            ) : matched.unplaced.length > 0 ? (
              <Note tone="warn">
                Not in this {doc.kind}&rsquo;s outline, so left out: {listed(matched.unplaced)}.
              </Note>
            ) : null}
            {!elsewhere && matched.fills.length > 0 && matched.missing.length > 0 ? (
              <Note tone={continues ? "warn" : "info"}>
                {continues
                  ? `It stopped part-way: say “continue” to the agent and paste the rest under this. Still to come: `
                  : "Nothing in the reply for: "}
                {listed(matched.missing.map((part) => part.marker))}.
              </Note>
            ) : null}
          </section>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Dialog.Close asChild>
          <Button variant="secondary">Cancel</Button>
        </Dialog.Close>
        <Button disabled={chosen.length === 0} onClick={() => onFill(chosen)}>
          {chosen.length > 0 ? `Fill in ${chosen.length} ${chosen.length === 1 ? "part" : "parts"}` : "Fill in"}
        </Button>
      </div>
    </>
  );
}

function Note({ tone, children }: { tone: "warn" | "info"; children: ReactNode }) {
  return (
    <p
      className={cn(
        "border-l-2 pl-3 text-xs leading-relaxed",
        tone === "warn" ? "border-accent text-ink" : "border-line-strong text-ink-muted",
      )}
    >
      {children}
    </p>
  );
}

/** "the abstract", "1.2 Problem Statement", "table Table 2.1 …" */
function partName(fill: Fill) {
  const { kind, marker } = fill.part;
  if (kind === "text") return marker;
  if (kind === "table") return marker.replace(/^Table/, "table");
  return kind;
}

/** The first few, and how many more. */
function listed(items: string[], shown = 6) {
  return items.length > shown
    ? `${items.slice(0, shown).join(", ")} and ${items.length - shown} more`
    : items.join(", ");
}
