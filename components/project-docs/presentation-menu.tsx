"use client";

import { ArrowSquareOut, Check, FolderOpen, Plus, SquaresFour } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Tip } from "@/components/ui/tooltip";
import { type Presentation, presentationName } from "@/lib/project-docs/slides";
import { listPresentations, type SavedPresentation } from "@/lib/project-docs/storage";
import { HoverGlide } from "@/components/ui/hover-glide";
import { edited, nameOf } from "./presentation-home";
import { SlideView } from "./slide-view";

/*
 * The editor's "All" button: the student's presentations in a menu under it,
 * so the open one stays in view while they look for another. The list is read
 * from the browser each time it opens; the open one shows as edited on screen
 * (its last change may not be saved yet). The home screen (delete, new, the
 * cards) is one more click away, at the bottom.
 */

const item = "flex cursor-default items-center gap-3 px-2 py-1.5 text-[13px] text-ink outline-none";

export function PresentationMenu({
  current,
  hrefFor,
  onNew,
}: {
  current: Presentation & { id: string };
  hrefFor: (id?: string) => Route;
  /** Starts a new presentation, as the editor's New button does. */
  onNew: () => void;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<SavedPresentation[] | null>(null);
  const [failed, setFailed] = useState(false);

  function load() {
    listPresentations()
      .then((list) => {
        setSaved(list);
        setFailed(false);
      })
      .catch((error) => {
        console.error(error);
        setFailed(true);
      });
  }

  // The open one as it is on screen; the rest as saved, last edited first.
  const presentations = saved
    ? saved.some((presentation) => presentation.id === current.id)
      ? saved.map((presentation) => (presentation.id === current.id ? current : presentation))
      : [current, ...saved]
    : null;

  return (
    <DropdownMenu.Root onOpenChange={(open) => open && load()}>
      <Tip label="Your presentations" side="bottom">
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="Your presentations" className="max-md:w-7 max-md:px-0">
            <SquaresFour size={14} aria-hidden /> <span className="hidden md:inline">All</span>
          </Button>
        </DropdownMenu.Trigger>
      </Tip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 flex max-h-(--radix-dropdown-menu-content-available-height) w-80 max-w-[calc(100vw-16px)] flex-col border border-line bg-surface shadow-float animate-fade"
          // A row's right-click menu opens outside this one: using it mustn't close this menu (which would take the
          // right-click menu with it before its item runs).
          onInteractOutside={(event) => {
            if ((event.target as Element | null)?.closest?.("[data-row-menu]")) event.preventDefault();
          }}
        >
          <div className="flex items-center justify-between gap-2 pr-1.5 pl-3 pt-1.5 pb-1">
            <DropdownMenu.Label className="font-mono text-[11px] text-ink-muted">Your presentations</DropdownMenu.Label>
            <Tip label="New presentation" side="left">
              <DropdownMenu.Item
                onSelect={onNew}
                aria-label="New presentation"
                className="inline-flex size-7 cursor-default items-center justify-center text-ink-muted outline-none hover:bg-sunken hover:text-ink data-[highlighted]:bg-sunken data-[highlighted]:text-ink"
              >
                <Plus size={14} aria-hidden />
              </DropdownMenu.Item>
            </Tip>
          </div>
          <div className="min-h-0 overflow-y-auto px-1 pb-1">
            <HoverGlide items='[role^="menuitem"]'>
              {failed ? (
                <p className="px-2 py-3 text-xs text-ink-muted">This browser blocked reading your presentations.</p>
              ) : !presentations ? (
                <div aria-hidden className="grid gap-1 px-2 py-1.5">
                  {[0, 1].map((row) => (
                    <div key={row} className="flex items-center gap-3">
                      <span className="skeleton block aspect-video w-20 shrink-0" />
                      <span className="skeleton block h-2.5 w-32" />
                    </div>
                  ))}
                </div>
              ) : (
                presentations.map((presentation) => {
                  const first = presentation.slides[0];
                  const name = nameOf(presentation);
                  const count = presentation.slides.length;
                  const isCurrent = presentation.id === current.id;
                  return (
                    <ContextMenu key={presentation.id}>
                      <ContextMenuTrigger asChild>
                        <DropdownMenu.Item asChild className={item}>
                          <Link
                            href={hrefFor(presentation.id)}
                            aria-current={isCurrent ? "page" : undefined}
                            aria-label={`${name}, ${count} ${count === 1 ? "slide" : "slides"}${isCurrent ? ", open now" : ""}`}
                          >
                            <span aria-hidden className="block w-20 shrink-0 outline outline-1 outline-line">
                              {first ? (
                                <SlideView
                                  slide={first}
                                  number={1}
                                  total={count}
                                  project={presentationName(presentation.slides)}
                                  defaultKicker=""
                                  theme={presentation.theme}
                                />
                              ) : (
                                <span className="block aspect-video bg-sunken" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={isCurrent ? "block truncate font-medium" : "block truncate"}>
                                {name}
                              </span>
                              <span className="block truncate text-xs text-ink-muted">
                                {count} {count === 1 ? "slide" : "slides"}
                                {isCurrent
                                  ? " · Open now"
                                  : edited(presentation.updatedAt)
                                    ? ` · ${edited(presentation.updatedAt)}`
                                    : ""}
                              </span>
                            </span>
                            {isCurrent ? <Check size={14} weight="bold" aria-hidden className="shrink-0" /> : null}
                          </Link>
                        </DropdownMenu.Item>
                      </ContextMenuTrigger>
                      <ContextMenuContent data-row-menu aria-label={name}>
                        <ContextMenuItem
                          icon={<FolderOpen size={14} />}
                          onSelect={() => router.push(hrefFor(presentation.id))}
                        >
                          Open
                        </ContextMenuItem>
                        <ContextMenuItem
                          icon={<ArrowSquareOut size={14} />}
                          onSelect={() => window.open(hrefFor(presentation.id), "_blank", "noopener")}
                        >
                          Open in a new tab
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })
              )}
            </HoverGlide>
          </div>
          <DropdownMenu.Separator className="h-px bg-line" />
          <div className="p-1">
            <HoverGlide items='[role^="menuitem"]'>
              <DropdownMenu.Item asChild className={item}>
                <Link href={hrefFor()}>
                  <SquaresFour size={14} aria-hidden className="text-ink-muted" />
                  <span className="flex-1">See all presentations</span>
                </Link>
              </DropdownMenu.Item>
            </HoverGlide>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
