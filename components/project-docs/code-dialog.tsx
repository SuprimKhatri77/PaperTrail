"use client";

import { Key } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useRef, useState, type FormEvent } from "react";

import { Corners } from "@/components/landing/frame";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { deviceId, forgetOn, postWithCode, type Refusal, saveCode, savedCode } from "@/lib/codes/client";
import { documentNames, prices } from "@/lib/pricing";
import type { DocKind } from "@/lib/project-docs/model";

/** What the code is wanted for: a download (Word, PDF) or the Write with AI prompt. */
export type CodePurpose = "download" | "prompt";

type Ask = { purpose: CodePurpose; message: string | null; resolve: (code: string | null) => void };

/**
 * The code a draft is unlocked with. `requireCode` answers the code this browser saved for the draft, or asks for
 * one (checked on the server before it's accepted), or null when the student cancels. A route that then refuses
 * the saved code calls `refused`: a code that can't work for this draft is forgotten and asked for again.
 */
export function useCodeGate({ kind, draftId }: { kind: DocKind; draftId: () => string | null }) {
  const [ask, setAsk] = useState<Ask | null>(null);

  function requireCode(purpose: CodePurpose, message: string | null = null): Promise<string | null> {
    const id = draftId();
    const known = id && !message ? savedCode(id) : null;
    if (known) return Promise.resolve(known);
    return new Promise((resolve) => setAsk({ purpose, message, resolve }));
  }

  /** After a route refused the code: forgets it when it can't work here, then asks again with the reason. */
  function refused(purpose: CodePurpose, reason: Refusal | null, message: string) {
    const id = draftId();
    if (id && reason && forgetOn.includes(reason)) saveCode(id, null);
    return requireCode(purpose, message);
  }

  const dialog = (
    <CodeDialog
      kind={kind}
      ask={ask}
      onDone={(code) => {
        const id = draftId();
        if (code && id) saveCode(id, code);
        ask?.resolve(code);
        setAsk(null);
      }}
    />
  );
  /**
   * Posts `body` with the draft's code to `url`, asking for a code first, and again (with the reason) while the
   * route refuses it. Null when the student cancels or the request failed (said in a toast by the caller's onError).
   */
  async function withCode<T>(
    purpose: CodePurpose,
    url: string,
    body: object,
    onError: (message: string) => void,
  ): Promise<T | null> {
    let code = await requireCode(purpose);
    while (code) {
      const answer = await postWithCode<T>(url, { ...body, code, deviceId: deviceId() });
      if (answer.ok) return answer.data;
      // Not about the code (offline, a server error, too many tries): say so and stop.
      if (!answer.reason || answer.reason === "tooManyTries") {
        onError(answer.message);
        return null;
      }
      code = await refused(purpose, answer.reason, answer.message);
    }
    return null;
  }

  return { requireCode, withCode, dialog };
}

function CodeDialog({ kind, ask, onDone }: { kind: DocKind; ask: Ask | null; onDone: (code: string | null) => void }) {
  const ids = useFieldIds();
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const prompt = ask?.purpose === "prompt";
  const name = documentNames[kind].toLowerCase();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ask || pending) return;
    setPending(true);
    setError(null);
    const answer = await postWithCode<{ tier: "manual" | "ai_prompt" }>("/api/codes/check", {
      code,
      deviceId: deviceId(),
      kind,
    });
    setPending(false);
    if (!answer.ok) {
      setError(answer.message);
      input.current?.focus();
      return;
    }
    if (prompt && answer.data.tier !== "ai_prompt") {
      setError("Write with AI comes with the AI prompt code. This one is a Manual code: it still downloads.");
      return;
    }
    setCode("");
    onDone(code.trim());
  }

  return (
    <Dialog.Root
      open={ask !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null);
          onDone(null);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
        >
          <Corners />
          <Dialog.Title className="flex items-center gap-2 text-lg font-medium tracking-[-0.01em]">
            <Key size={18} aria-hidden /> {prompt ? "Write with AI needs a code" : "Enter your code"}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            {prompt
              ? `The Write with AI prompt comes with the ${name}'s AI prompt code.`
              : `Downloading the ${name} needs its code. Writing and the preview stay free.`}
          </Dialog.Description>
          {ask?.message ? <Alert className="mt-4">{ask.message}</Alert> : null}
          <form onSubmit={(event) => void submit(event)} className="mt-5 grid gap-4">
            <Field label="Code" htmlFor={ids("code")} error={error ?? undefined}>
              <Input
                ref={input}
                id={ids("code")}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="characters"
                aria-invalid={error ? true : undefined}
                className="font-mono tracking-wider uppercase"
              />
            </Field>
            <p className="font-mono text-[11px] leading-relaxed text-ink-muted">
              No code yet? The {name} is Rs {prices[kind].manual}, or Rs {prices[kind].ai_prompt} with Write with AI.{" "}
              <Link href={"/pricing" as Route} className="text-ink underline underline-offset-4">
                How to get one
              </Link>
            </p>
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" pending={pending} disabled={!code.trim()}>
                {prompt ? "Get the prompt" : "Download"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
