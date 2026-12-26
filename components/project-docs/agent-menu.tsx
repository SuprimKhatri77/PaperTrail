"use client";

import { ArrowSquareOut, ChatCircleDots, Check, ClipboardText, Copy, Key, Sparkle, X } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Tip } from "@/components/ui/tooltip";
import { type Fill, matchReply, parseReply } from "@/lib/project-docs/agent";
import { plainText } from "@/lib/project-docs/markup";
import type { ProjectDoc } from "@/lib/project-docs/model";
import { cn } from "@/lib/utils";

import { HoverGlide } from "@/components/ui/hover-glide";
import { ChatGptLogo, ClaudeLogo, GeminiLogo } from "./provider-logos";

/*
 * Writing with the student's own AI agent: the Write with AI menu copies a prompt made from this draft's outline
 * (and opens the agent's site). The prompt comes from the server once the draft's AI prompt code is in
 * (lib/codes; `prompt` is null until then, and the menu asks for the code instead), and the paste panel, in the form's place beside the pages, takes the agent's reply,
 * shows what it fills and what it would replace, and fills it in (agent.ts has the format).
 */

const iconBelowLg = "max-lg:w-7 max-lg:px-0";
/** The paste panel's box, which the menu focuses after opening the panel. */
const replyBox = "pd-agent-reply";

/** Longest link we put the prompt in: Claude cuts a ?q= off at about 14k characters, and servers limit URL length. */
const maxPrefilledUrl = 14_000;

/** `prefill` is the site's query-string link, which opens with the prompt in the box (Gemini has none). */
export const providers = [
  {
    name: "Claude",
    href: "https://claude.ai/new",
    prefill: "https://claude.ai/new?q=",
    site: "claude.ai",
    Logo: ClaudeLogo,
  },
  {
    name: "ChatGPT",
    href: "https://chatgpt.com/",
    prefill: "https://chatgpt.com/?q=",
    site: "chatgpt.com",
    Logo: ChatGptLogo,
  },
  { name: "Gemini", href: "https://gemini.google.com/app", prefill: null, site: "gemini.google.com", Logo: GeminiLogo },
] as const;

/** The link with the prompt in it, or null when the site has no such link or the prompt is too long for one. */
export function prefilledHref(prefill: string | null, prompt: string) {
  if (!prefill) return null;
  const href = prefill + encodeURIComponent(prompt);
  return href.length <= maxPrefilledUrl ? href : null;
}

const panel = "z-50 w-72 border border-line bg-surface p-1 shadow-float animate-fade";
const label = "px-2.5 pt-1.5 pb-1 font-mono text-[11px] text-ink-muted";
const item = "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none";

/** Copies the prompt, and says what to do next; when the browser won't, opens the panel where it can be copied by hand. */
async function copyPrompt(prompt: string, where: string, onFallback: () => void, prefilled = false) {
  try {
    await navigator.clipboard.writeText(prompt);
    toast.success("Prompt copied", {
      description: prefilled
        ? `It's in the box. If it isn't, paste it. Then tell ${where} about your project, and come back to Write with AI, Paste its reply.`
        : `Paste it into ${where} and tell it about your project. Then come back to Write with AI, Paste its reply.`,
      duration: 8000,
    });
  } catch {
    toast.error("Couldn't copy the prompt", {
      description: "Copy it from the panel instead.",
      action: { label: "Show it", onClick: onFallback },
    });
  }
}

export function AgentMenu({
  doc,
  prompt,
  onOpen,
  onUnlock,
  onPaste,
  onShowPrompt,
  onChat,
}: {
  doc: ProjectDoc;
  /** The prompt for the outline as it was when the menu last opened; null without the AI prompt code. */
  prompt: string | null;
  /** The menu opened: fetch the prompt again (the outline may have changed), if a code is saved. */
  onOpen: () => void;
  /** Asks for the AI prompt code, then shows the prompt. */
  onUnlock: () => void;
  /** Opens the paste panel. */
  onPaste: () => void;
  /** Opens the paste panel with the prompt showing, to copy by hand. */
  onShowPrompt: () => void;
  /** Opens the agent's chat (a demo): only where it's on. */
  onChat?: () => void;
}) {
  // The paste panel takes the focus when it opens, rather than the menu handing it back to its button.
  const toPanel = useRef(false);
  return (
    <DropdownMenu.Root onOpenChange={(open) => open && onOpen()}>
      <Tip label="Write a first draft with your own AI agent" side="bottom">
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="Write with AI" className={iconBelowLg}>
            <Sparkle size={14} aria-hidden /> <span className="hidden lg:inline">Write with AI</span>
          </Button>
        </DropdownMenu.Trigger>
      </Tip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className={panel}
          onCloseAutoFocus={(event) => {
            if (!toPanel.current) return;
            toPanel.current = false;
            event.preventDefault();
            document.getElementById(replyBox)?.focus();
          }}
        >
          <HoverGlide items='[role^="menuitem"]'>
            {prompt === null ? (
              <>
                <DropdownMenu.Label className={label}>Comes with the AI prompt code</DropdownMenu.Label>
                <DropdownMenu.Item className={item} onSelect={onUnlock}>
                  <Key size={16} aria-hidden className="shrink-0 text-ink-soft" />
                  <span className="flex-1">Enter your code</span>
                </DropdownMenu.Item>
              </>
            ) : (
              <>
                <DropdownMenu.Label className={label}>Copy the prompt and open</DropdownMenu.Label>
                {providers.map(({ name, href, prefill, site, Logo }) => {
                  const prefilled = prefilledHref(prefill, prompt);
                  return (
                    <DropdownMenu.Item key={name} asChild className={item}>
                      {/* A real link, so the new tab opens on the click itself; the copy starts in the same click. */}
                      <a
                        href={prefilled ?? href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void copyPrompt(prompt, name, onShowPrompt, prefilled !== null)}
                      >
                        <Logo size={16} className="shrink-0" />
                        <span className="flex-1">{name}</span>
                        <span className="text-xs text-ink-muted">{site}</span>
                        <ArrowSquareOut size={12} aria-hidden className="shrink-0 text-ink-muted" />
                      </a>
                    </DropdownMenu.Item>
                  );
                })}
                <DropdownMenu.Item
                  className={item}
                  onSelect={() => void copyPrompt(prompt, "your agent", onShowPrompt)}
                >
                  <Copy size={16} aria-hidden className="shrink-0 text-ink-soft" />
                  <span className="flex-1">Copy prompt only</span>
                  <span className="text-xs text-ink-muted">any agent</span>
                </DropdownMenu.Item>
              </>
            )}
            <DropdownMenu.Item className={item} disabled>
              <Sparkle size={16} aria-hidden className="shrink-0 text-ink-muted" />
              <span className="flex-1 text-ink-muted">AI writes it here</span>
              <Badge mono>soon</Badge>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              className={item}
              onSelect={() => {
                toPanel.current = true;
                onPaste();
              }}
            >
              <ClipboardText size={16} aria-hidden className="shrink-0 text-ink-soft" />
              <span className="flex-1">Paste its reply</span>
            </DropdownMenu.Item>
            {onChat ? (
              <DropdownMenu.Item className={item} onSelect={onChat}>
                <ChatCircleDots size={16} aria-hidden className="shrink-0 text-ink-soft" />
                <span className="flex-1">Chat with the agent</span>
                <Badge mono>demo</Badge>
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <p className="px-2.5 py-1.5 text-xs leading-snug text-ink-muted">
              The prompt has this {doc.kind === "internship" ? "internship report" : doc.kind}&rsquo;s outline and no
              names or college. The agent asks about your project and how you want it (chapter by chapter gives fuller
              text); paste each code block it writes.
            </p>
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The agent's reply pasted in, in the form's place: what it fills, what it would replace, and Fill in. */
export function PastePanel({
  doc,
  prompt,
  onUnlock,
  showPrompt,
  onFill,
  onClose,
  className,
}: {
  doc: ProjectDoc;
  /** The prompt, or null without the AI prompt code (agent-menu.tsx). */
  prompt: string | null;
  /** Asks for the AI prompt code. */
  onUnlock: () => void;
  /** Opened to copy the prompt by hand (the browser wouldn't). */
  showPrompt?: boolean;
  /** Puts them in (drawing its diagrams first). */
  onFill: (fills: Fill[]) => Promise<void>;
  onClose: () => void;
  className?: string;
}) {
  const [filling, setFilling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showing, setShowing] = useState(showPrompt ?? false);
  const [reply, setReply] = useState("");
  /** Parts with the student's own text that they ticked to replace, by part key. */
  const [replacing, setReplacing] = useState<ReadonlySet<string>>(new Set());
  const matched = useMemo(() => (reply.trim() ? matchReply(doc, reply) : null), [doc, reply]);

  const fresh = matched?.fills.filter((fill) => fill.state === "new") ?? [];
  const mine = matched?.fills.filter((fill) => fill.state === "replaces") ?? [];
  const chosen = [...fresh, ...mine.filter((fill) => replacing.has(fill.part.key))];
  const diagrams = chosen.filter((fill) => fill.part.kind === "diagram");
  // More to come: the reply so far ends with "@@ continue" (each reply but the last of several does).
  const continues = useMemo(() => /^continue\b/i.test(parseReply(reply).at(-1)?.marker ?? ""), [reply]);
  /** Most of the reply fits nothing here: written for another document's outline. */
  const elsewhere = matched !== null && matched.unplaced.length > matched.fills.length;

  async function copy() {
    if (prompt === null) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowing(true);
      toast.error("Couldn't copy the prompt", { description: "Select it below and copy it from there." });
    }
  }

  return (
    <section aria-label="Paste your agent's reply" className={cn("flex min-h-0 min-w-0 flex-col", className)}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        <ClipboardText size={14} aria-hidden className="text-ink-soft" />
        <h2 className="text-sm font-medium text-ink">Paste your agent&rsquo;s reply</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to the form"
          className="-mr-2 ml-auto inline-flex h-8 items-center gap-1.5 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={14} aria-hidden /> <span className="hidden sm:inline">Back to the form</span>
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5">
        <div className="grid gap-2">
          <label htmlFor={replyBox} className="text-sm font-medium text-ink">
            Its reply
          </label>
          <p className="text-sm leading-relaxed text-ink-soft">
            It first asks how you want it: chapter by chapter gives fuller text. Copy each code block it writes and
            paste it here; when one ends with &ldquo;@@ continue&rdquo;, say &ldquo;continue&rdquo; and paste the next
            under it.
          </p>
          <Textarea
            id={replyBox}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            spellCheck={false}
            placeholder="@@ title …"
            className="max-h-72 min-h-36 font-mono text-xs"
          />
        </div>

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
            {diagrams.length > 0 ? (
              <ul aria-label="Diagrams it draws" className="grid grid-cols-[minmax(0,1fr)] gap-1 text-xs text-ink-soft">
                {diagrams.map((fill) => (
                  <li key={fill.part.key} className="flex min-w-0 gap-1.5">
                    <span className="min-w-0 truncate">Draws {fill.part.marker}</span>
                    {fill.about ? <span className="shrink-0 text-ink-muted">· {fill.about}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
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
                Most of it isn&rsquo;t in this {doc.kind === "internship" ? "internship report" : doc.kind}&rsquo;s
                outline: was the prompt copied for another document or format? Copy the prompt again from Write with AI
                and give it to your agent. Left out: {listed(matched.unplaced)}.
              </Note>
            ) : matched.unplaced.length > 0 ? (
              <Note tone="warn">
                Not in this {doc.kind === "internship" ? "internship report" : doc.kind}&rsquo;s outline, so left out:{" "}
                {listed(matched.unplaced)}.
              </Note>
            ) : null}
            {!elsewhere && matched.fills.length > 0 && matched.missing.length > 0 ? (
              <Note tone={continues ? "warn" : "info"}>
                {continues
                  ? `More to come: say “continue” to the agent and paste its next block under this. Still to come: `
                  : "Nothing in the reply for: "}
                {listed(matched.missing.map((part) => part.marker))}.
              </Note>
            ) : null}
          </section>
        ) : null}

        <div className="mt-6 grid gap-2 border-t border-line pt-4">
          <p className="text-xs leading-relaxed text-ink-muted">
            No reply yet? Copy the prompt (it has this {doc.kind === "internship" ? "internship report" : doc.kind}
            &rsquo;s outline and no names or college), give it to your agent with what your project is, who uses it,
            what it does and how it&rsquo;s built.
          </p>
          {prompt === null ? (
            <Button size="sm" variant="secondary" onClick={onUnlock} className="w-fit">
              <Key size={14} aria-hidden /> Enter your AI prompt code
            </Button>
          ) : null}
          <div className={cn("flex flex-wrap items-center gap-3", prompt === null && "hidden")}>
            <Button size="sm" variant="secondary" onClick={copy} className="w-fit">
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
          {showing && prompt !== null ? (
            <pre className="max-h-72 overflow-auto border border-line bg-sunken p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-soft select-all">
              {prompt}
            </pre>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
        <Button variant="secondary" onClick={onClose} disabled={filling}>
          Cancel
        </Button>
        <Button
          disabled={chosen.length === 0}
          pending={filling}
          onClick={async () => {
            setFilling(true);
            try {
              await onFill(chosen);
            } finally {
              setFilling(false);
            }
          }}
        >
          {chosen.length > 0 ? `Fill in ${chosen.length} ${chosen.length === 1 ? "part" : "parts"}` : "Fill in"}
        </Button>
      </div>
    </section>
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
  if (kind === "text" || kind === "diagram") return marker;
  if (kind === "table") return marker.replace(/^Table/, "table");
  return kind;
}

/** The first few, and how many more. */
function listed(items: string[], shown = 6) {
  return items.length > shown
    ? `${items.slice(0, shown).join(", ")} and ${items.length - shown} more`
    : items.join(", ");
}
