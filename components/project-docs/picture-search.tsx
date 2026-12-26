"use client";

import { Check, MagnifyingGlass, X } from "@phosphor-icons/react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bone } from "@/components/ui/skeletons";
import { Spinner } from "@/components/ui/spinner";
import { OpenverseError, type OpenversePicture, searchOpenverse } from "@/lib/project-docs/openverse";
import { cn } from "@/lib/utils";

/** What a dragged result carries (its id); the slide takes it from `onDragPicture`'s picture, not from the drag. */
export const pictureDrag = "application/x-hernehoraa-picture";

/** Puts a result on the slide as if it were clicked: the slide calls it when a result is dropped on it. */
export type PictureSearchHandle = { pick: (picture: OpenversePicture) => Promise<void> };

type Found =
  | { state: "idle" }
  | { state: "searching" }
  | { state: "done"; results: OpenversePicture[] }
  | { state: "limit" }
  | { state: "failed" };

/**
 * Search pictures: a panel beside the slide (the editor's right column) that asks Openverse for pictures free to use
 * with credit. It searches only on Enter or the button, never as the student types, because a network gets 10
 * searches a day. Picking one hands it to the slide (`onPick`) and the panel stays, to try another; when that fails,
 * it says so. A result can be dragged onto the slide too: `onDragPicture` says which one is in the air, and the
 * slide's drop calls `ref.pick` with it. Remount it (a key) for a new slide, so it starts from that slide's words
 * with no old results.
 */
export function PictureSearch({
  ref,
  initialQuery,
  slideLabel,
  onPick,
  onDragPicture,
  onClose,
}: {
  ref?: Ref<PictureSearchHandle>;
  initialQuery: string;
  /** Which slide the pictures go on, e.g. "slide 4". */
  slideLabel: string;
  onPick: (picture: OpenversePicture) => Promise<void>;
  /** The result being dragged, or null when the drag ends. */
  onDragPicture?: (picture: OpenversePicture | null) => void;
  onClose: () => void;
}) {
  return (
    <section
      aria-labelledby="sd-picture-search-title"
      className="grid min-h-0 flex-1 grid-rows-[auto_auto_auto_minmax(0,1fr)] gap-3 p-4 sm:p-5"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      <SearchBody
        ref={ref}
        initialQuery={initialQuery}
        slideLabel={slideLabel}
        onPick={onPick}
        onDragPicture={onDragPicture}
        onClose={onClose}
      />
    </section>
  );
}

function SearchBody({
  ref,
  initialQuery,
  slideLabel,
  onPick,
  onDragPicture,
  onClose,
}: {
  ref?: Ref<PictureSearchHandle>;
  initialQuery: string;
  slideLabel: string;
  onPick: (picture: OpenversePicture) => Promise<void>;
  onDragPicture?: (picture: OpenversePicture | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [found, setFound] = useState<Found>({ state: "idle" });
  const [picking, setPicking] = useState<string>();
  const [pickFailed, setPickFailed] = useState(false);
  /** The picture last put on the slide, marked in the results. */
  const [picked, setPicked] = useState<string>();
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
      setPicked(picture.id);
    } catch (error) {
      console.error(error);
      setPickFailed(true);
    } finally {
      setPicking(undefined);
    }
  }

  useImperativeHandle(ref, () => ({ pick }));

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <h2 id="sd-picture-search-title" className="text-base font-medium tracking-[-0.01em]">
          Search pictures
        </h2>
        <Button variant="ghost" size="sm" aria-label="Close pictures" onClick={onClose} className="-mt-1 -mr-2">
          <X size={14} aria-hidden />
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-ink-muted">
        For {slideLabel}. Pictures from Openverse, free to use with credit. A network gets 10 searches a day.
        <span className="max-lg:hidden"> Click one, or drag it onto the slide.</span>
      </p>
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
          <>
            <p className="sr-only">Searching&hellip;</p>
            <PicturesSkeleton />
          </>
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
            ) : picked ? (
              <p className="pb-2 text-xs text-ink-soft">On the slide. Pick another to swap it.</p>
            ) : null}
            <ul className={resultsGrid} aria-label="Pictures found">
              {found.results.map((picture) => (
                <li key={picture.id}>
                  <button
                    type="button"
                    disabled={Boolean(picking)}
                    draggable={!picking}
                    onDragStart={(event) => {
                      event.dataTransfer.setData(pictureDrag, picture.id);
                      event.dataTransfer.effectAllowed = "copy";
                      onDragPicture?.(picture);
                    }}
                    onDragEnd={() => onDragPicture?.(null)}
                    onClick={() => void pick(picture)}
                    aria-label={`${picture.title || "Untitled"}${picture.creator ? ` by ${picture.creator}` : ""}`}
                    aria-pressed={picked === picture.id}
                    className="group grid w-full cursor-pointer gap-1.5 text-left disabled:cursor-wait disabled:opacity-60"
                  >
                    <span
                      className={cn(
                        "relative block aspect-[4/3] overflow-hidden border bg-sunken group-hover:border-ink group-focus-visible:outline-2 group-focus-visible:outline-ink",
                        picked === picture.id ? "border-ink outline-2 outline-ink" : "border-line",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- a thumbnail from Openverse */}
                      <img
                        src={picture.thumbnail}
                        alt={picture.title}
                        loading="lazy"
                        draggable={false}
                        className="size-full object-cover"
                      />
                      {picking === picture.id ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-surface/60">
                          <Spinner />
                        </span>
                      ) : picked === picture.id ? (
                        <span className="absolute top-1.5 right-1.5 inline-flex size-5 items-center justify-center bg-ink text-surface">
                          <Check size={12} weight="bold" aria-hidden />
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

/** The results' grid: two across beside the slide, three on a wider screen below lg where the panel takes the slide's place. */
const resultsGrid = "grid grid-cols-2 gap-3 max-lg:sm:grid-cols-3";

/** While Openverse answers: grey tiles shaped like the results (the picture, then its creator's line). */
function PicturesSkeleton() {
  return (
    <ul aria-hidden className={resultsGrid}>
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="grid gap-1.5">
          <span className="skeleton block aspect-[4/3]" />
          <Bone className="h-2.5 w-2/3" />
        </li>
      ))}
    </ul>
  );
}
