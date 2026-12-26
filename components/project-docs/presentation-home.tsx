"use client";

import { ArrowSquareOut, DotsThree, FolderOpen, Plus, Trash } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { type Presentation, presentationName } from "@/lib/project-docs/slides";
import type { SavedPresentation } from "@/lib/project-docs/storage";
import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";
import { SlideView, slideCss } from "./slide-view";

/*
 * The Slides tool's first screen once there is something saved: the student's
 * presentations as cards, each showing its first slide in its own style, and a
 * card to start a new one.
 */

const menuItem = "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none";

/** "Edited today, 14:05", "Edited Dec 3". */
export function edited(updatedAt: string) {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date().toDateString() === date.toDateString();
  return today
    ? `Edited today, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
    : `Edited ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })}`;
}

export const nameOf = (presentation: Presentation) => presentationName(presentation.slides) || "Untitled presentation";

export function PresentationHome({
  presentations,
  hrefFor,
  onNew,
  onDelete,
}: {
  presentations: SavedPresentation[];
  hrefFor: (id: string) => Route;
  onNew: () => void;
  onDelete: (presentation: SavedPresentation) => void;
}) {
  const router = useRouter();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <style>{slideCss}</style>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Your presentations</h2>
        <p className="mt-1.5 text-sm text-ink-muted">Saved in this browser. Open one to carry on, or start another.</p>
        <ul aria-label="Your presentations" className="mt-8 grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          <li>
            <button
              type="button"
              onClick={onNew}
              className="group flex h-14 w-full items-center justify-center gap-2 border sm:aspect-video sm:h-auto sm:flex-col border-dashed border-line-strong text-sm text-ink-soft transition-colors hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Plus size={18} aria-hidden className="transition-transform duration-150 group-hover:scale-110" />
              New presentation
            </button>
          </li>
          {presentations.map((presentation) => {
            const first = presentation.slides[0];
            const name = nameOf(presentation);
            return (
              <li key={presentation.id} className="group relative">
                {/* Right-click: the card's own menu (the "More" button below has Delete too). */}
                <ContextMenu>
                  <ContextMenuTrigger asChild>
                    <Link
                      href={hrefFor(presentation.id)}
                      aria-label={`${name}, ${presentation.slides.length} ${presentation.slides.length === 1 ? "slide" : "slides"}`}
                      className="block focus-visible:outline-none"
                    >
                      <span className="block outline outline-1 outline-line transition-[outline-color,outline-width] duration-150 group-hover:outline-ink/40 group-has-[:focus-visible]:outline-2 group-has-[:focus-visible]:outline-ink">
                        {first ? (
                          <SlideView
                            slide={first}
                            number={1}
                            total={presentation.slides.length}
                            project={presentationName(presentation.slides)}
                            defaultKicker=""
                            theme={presentation.theme}
                          />
                        ) : (
                          <span className="flex aspect-video items-center justify-center bg-sunken text-xs text-ink-muted">
                            No slides
                          </span>
                        )}
                      </span>
                      <span className="mt-2.5 block truncate pr-8 text-sm font-medium text-ink">{name}</span>
                      <span className="mt-0.5 block truncate pr-8 text-xs text-ink-muted">
                        {presentation.slides.length} {presentation.slides.length === 1 ? "slide" : "slides"}
                        {edited(presentation.updatedAt) ? ` · ${edited(presentation.updatedAt)}` : ""}
                      </span>
                    </Link>
                  </ContextMenuTrigger>
                  <ContextMenuContent aria-label={name}>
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
                    <ContextMenuSeparator />
                    <ContextMenuItem icon={<Trash size={14} />} danger onSelect={() => onDelete(presentation)}>
                      Delete
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger
                    aria-label={`More for ${name}`}
                    className="absolute right-0 bottom-1 inline-flex size-7 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-ink data-[state=open]:bg-sunken data-[state=open]:text-ink"
                  >
                    <DotsThree size={18} weight="bold" aria-hidden />
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={4}
                      collisionPadding={8}
                      className="z-50 w-44 border border-line bg-surface p-1 shadow-float animate-fade"
                    >
                      <HoverGlide items='[role^="menuitem"]'>
                        <DropdownMenu.Item
                          className={cn(menuItem, "text-danger")}
                          onSelect={() => onDelete(presentation)}
                        >
                          <Trash size={14} aria-hidden className="text-danger" /> Delete
                        </DropdownMenu.Item>
                      </HoverGlide>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
