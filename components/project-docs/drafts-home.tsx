"use client";

import { DotsThree, FileText, FolderOpen, Plus, Trash } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";

import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { plainText } from "@/lib/project-docs/markup";
import type { DocKind } from "@/lib/project-docs/model";
import type { SavedDraft } from "@/lib/project-docs/storage";
import { formatLabel } from "@/lib/project-docs/universities";
import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";
import { edited } from "./presentation-home";

/*
 * The writer's first screen once there is something saved: the student's
 * proposals and reports, the last edited first, each to open or delete, and a
 * way to start another of each kind.
 */

const menuItem = "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none";

const groups: { kind: DocKind; title: string; add: string }[] = [
  { kind: "proposal", title: "Proposals", add: "New proposal" },
  { kind: "report", title: "Reports", add: "New report" },
  { kind: "internship", title: "Internship reports", add: "New internship report" },
];

/** The draft's name in the list: its title, or for an internship report, where it was. */
export const draftName = (draft: SavedDraft) => {
  const { details, kind } = draft.doc;
  const title = plainText(details.title).trim();
  if (kind === "internship")
    return (
      title ||
      (details.organization.trim() ? `Internship at ${details.organization.trim()}` : "Untitled internship report")
    );
  return title || `Untitled ${kind}`;
};

export function DraftsHome({
  drafts,
  onOpen,
  onNew,
  onDelete,
  onOpenFile,
}: {
  drafts: SavedDraft[];
  onOpen: (id: string) => void;
  onNew: (kind: DocKind) => void;
  onDelete: (draft: SavedDraft) => void;
  onOpenFile: () => void;
}) {
  return (
    <div className="lp-hatch min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">Your drafts</h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Saved in this browser. Open one to carry on, or start another.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenFile}>
            <FolderOpen size={14} aria-hidden /> Open a draft file
          </Button>
        </div>
        {groups.map((group) => {
          const mine = drafts.filter((draft) => draft.doc.kind === group.kind);
          return (
            <section key={group.kind} aria-labelledby={`drafts-${group.kind}`} className="mt-10">
              <h3 id={`drafts-${group.kind}`} className="font-mono text-[11px] tracking-wide text-ink-muted uppercase">
                {group.title} · {mine.length}
              </h3>
              <ul aria-label={group.title} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {mine.map((draft) => {
                  const name = draftName(draft);
                  const when = edited(draft.doc.updatedAt);
                  return (
                    <li key={draft.id} className="group relative">
                      <ContextMenu>
                        <ContextMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={() => onOpen(draft.id)}
                            aria-label={`${name}, ${group.kind === "internship" ? "internship report" : group.kind}`}
                            className="flex h-full w-full items-start gap-3 border border-line bg-surface p-4 pr-10 text-left transition-colors hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          >
                            <FileText size={20} aria-hidden className="mt-0.5 shrink-0 text-ink-muted" />
                            <span className="min-w-0">
                              <span className="line-clamp-2 text-sm font-medium text-ink">{name}</span>
                              <span className="mt-1 block truncate text-xs text-ink-muted">
                                {formatLabel(draft.doc.details.university)}
                                {when ? ` · ${when}` : ""}
                              </span>
                            </span>
                          </button>
                        </ContextMenuTrigger>
                        <ContextMenuContent aria-label={name}>
                          <ContextMenuItem icon={<FolderOpen size={14} />} onSelect={() => onOpen(draft.id)}>
                            Open
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem icon={<Trash size={14} />} danger onSelect={() => onDelete(draft)}>
                            Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger
                          aria-label={`More for ${name}`}
                          className="absolute top-2 right-2 inline-flex size-7 items-center justify-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-ink data-[state=open]:bg-sunken data-[state=open]:text-ink"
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
                                onSelect={() => onDelete(draft)}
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
                <li>
                  <button
                    type="button"
                    onClick={() => onNew(group.kind)}
                    className="group flex h-full min-h-[4.5rem] w-full items-center justify-center gap-2 border border-dashed border-line-strong text-sm text-ink-soft transition-colors hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <Plus size={16} aria-hidden className="transition-transform duration-150 group-hover:scale-110" />
                    {group.add}
                  </button>
                </li>
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
