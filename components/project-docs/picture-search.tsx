"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { OpenverseError, type OpenversePicture, searchOpenverse } from "@/lib/project-docs/openverse";

type Found =
  | { state: "idle" }
  | { state: "searching" }
  | { state: "done"; results: OpenversePicture[] }
  | { state: "limit" }
  | { state: "failed" };

/**
 * Search pictures: a dialog that asks Openverse for pictures free to use with credit. It searches only on Enter or
 * the button, never as the student types, because a network gets 10 searches a day. Picking one hands it back
 * (`onPick`); the dialog closes once that's done, and stays open, saying so, when it fails.
 */
export function PictureSearch({
  open,
  onOpenChange,
  initialQuery,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery: string;
  onPick: (picture: OpenversePicture) => Promise<void>;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[90dvh] w-[min(94vw,720px)] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_auto_auto_minmax(0,1fr)] gap-3 overflow-hidden border border-line-strong bg-surface p-5 shadow-float animate-fade sm:p-6">
          {/* Mounted only while open, so each opening starts from the slide's text with no old results. */}
          <SearchBody initialQuery={initialQuery} onPick={onPick} onDone={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchBody({
  initialQuery,
  onPick,
  onDone,
}: {
  initialQuery: string;
  onPick: (picture: OpenversePicture) => Promise<void>;
  onDone: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [found, setFound] = useState<Found>({ state: "idle" });
  const [picking, setPicking] = useState<string>();
  const [pickFailed, setPickFailed] = useState(false);
  const request = useRef<AbortController>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function search() {
    const text = query.trim();
    if (!text || found.state === "searching") return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setFound({ state: "searching" });
    setPickFailed(false);
    try {
      const { results } = await searchOpenverse(text, controller.signal);
      setFound({ state: "done", results });
    } catch (error) {
      if (controller.signal.aborted) return;
      setFound({ state: error instanceof OpenverseError && error.kind === "limit" ? "limit" : "failed" });
    }
  }

  async function pick(picture: OpenversePicture) {
    if (picking) return;
    setPicking(picture.id);
    setPickFailed(false);
    try {
      await onPick(picture);
      onDone();
    } catch (error) {
      console.error(error);
      setPickFailed(true);
    } finally {
      setPicking(undefined);
    }
  }

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <Dialog.Title className="text-lg font-medium tracking-[-0.01em]">Search pictures</Dialog.Title>
        <Dialog.Close asChild>
          <Button variant="ghost" size="sm" aria-label="Close">
            <X size={14} aria-hidden />
          </Button>
        </Dialog.Close>
      </div>
      <Dialog.Description className="text-xs leading-relaxed text-ink-muted">
        Pictures from Openverse, free to use with credit. A network gets 10 searches a day.
      </Dialog.Description>
      <form
        className="flex gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search for"
          placeholder="e.g. water filter"
          maxLength={200}
          autoFocus
        />
        <Button type="submit" variant="secondary" pending={found.state === "searching"} disabled={!query.trim()}>
          <MagnifyingGlass size={14} aria-hidden /> Search
        </Button>
      </form>
      <div className="min-h-0 overflow-y-auto" aria-live="polite">
        {found.state === "searching" ? (
          <p className="flex items-center gap-2 py-8 text-sm text-ink-muted">
            <Spinner /> Searching&hellip;
          </p>
        ) : found.state === "limit" ? (
          <p className="py-8 text-sm text-ink-soft">
            Openverse&rsquo;s 10 searches a day from this network are used up. Try again tomorrow, or paste or choose a
            picture.
          </p>
        ) : found.state === "failed" ? (
          <p className="py-8 text-sm text-danger">Couldn&rsquo;t search Openverse just now. Try again.</p>
        ) : found.state === "done" && found.results.length === 0 ? (
          <p className="py-8 text-sm text-ink-soft">No pictures found. Try other words.</p>
        ) : found.state === "done" ? (
          <>
            {pickFailed ? (
              <p className="pb-2 text-sm text-danger">Couldn&rsquo;t get that picture. Try another.</p>
            ) : null}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" aria-label="Pictures found">
              {found.results.map((picture) => (
                <li key={picture.id}>
                  <button
                    type="button"
                    disabled={Boolean(picking)}
                    onClick={() => void pick(picture)}
                    aria-label={`${picture.title || "Untitled"}${picture.creator ? ` by ${picture.creator}` : ""}`}
                    className="group grid w-full cursor-pointer gap-1.5 text-left disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="relative block aspect-[4/3] overflow-hidden border border-line bg-sunken group-hover:border-ink group-focus-visible:outline-2 group-focus-visible:outline-ink">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a thumbnail from Openverse */}
                      <img
                        src={picture.thumbnail}
                        alt={picture.title}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      {picking === picture.id ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-surface/60">
                          <Spinner />
                        </span>
                      ) : null}
                    </span>
                    <span className="truncate text-xs text-ink-muted" aria-hidden>
                      {picture.creator || "Unknown creator"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </>
  );
}
