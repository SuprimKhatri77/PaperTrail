"use client";

import { ArrowSquareOut, FileText, FolderOpen, PresentationChart } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Spinner } from "@/components/ui/spinner";
import { DataTable, EmptyState, RowCount, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { Tab, TabCount, Tabs, TabsList } from "@/components/ui/tabs";
import { presentationName } from "@/lib/project-docs/slides";
import { listDrafts, listPresentations } from "@/lib/project-docs/storage";
import { formatLabel } from "@/lib/project-docs/universities";
import { draftName } from "./drafts-home";
import { edited } from "./presentation-home";

/*
 * Everything this browser has saved, in one list: the writer's proposals, reports and internship reports and the
 * Slides tool's presentations, the last edited first. A row opens its document straight in its tool, so the student
 * skips the tool's landing page, its start button and its own list. Read from IndexedDB here; nothing reaches the server.
 */

type Kind = "proposal" | "report" | "internship" | "slides";
type Item = { key: string; kind: Kind; name: string; detail: string; updatedAt: string; href: Route };
type Filter = "all" | "writing" | "slides";

const kindLabel: Record<Kind, string> = {
  proposal: "Proposal",
  report: "Report",
  internship: "Internship report",
  slides: "Slides",
};

const inFilter = (item: Item, filter: Filter) =>
  filter === "all" || (filter === "slides" ? item.kind === "slides" : item.kind !== "slides");

async function loadItems(): Promise<Item[]> {
  const [drafts, presentations] = await Promise.all([listDrafts(), listPresentations()]);
  const items: Item[] = [
    ...drafts.map((draft) => ({
      key: `draft:${draft.id}`,
      kind: draft.doc.kind,
      name: draftName(draft),
      detail: formatLabel(draft.doc.details.university),
      updatedAt: draft.doc.updatedAt,
      href: `/tools/project-docs?draft=${encodeURIComponent(draft.id)}` as Route,
    })),
    ...presentations.map((presentation) => ({
      key: `presentation:${presentation.id}`,
      kind: "slides" as const,
      name: presentationName(presentation.slides) || "Untitled presentation",
      detail: `${presentation.slides.length} ${presentation.slides.length === 1 ? "slide" : "slides"}`,
      updatedAt: presentation.updatedAt,
      href: `/tools/slides?deck=${encodeURIComponent(presentation.id)}` as Route,
    })),
  ];
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function MyDocuments() {
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let live = true;
    loadItems().then(
      (loaded) => {
        if (live) setItems(loaded);
      },
      (error: unknown) => {
        console.error(error);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  if (failed)
    return (
      <EmptyState
        title="Couldn't read this browser's saved documents"
        description="The browser blocked it (a private window does). Your documents are only in the browser you wrote them in."
      />
    );
  if (!items)
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-14 text-sm text-ink-muted">
        <Spinner /> Loading your documents
      </div>
    );
  if (items.length === 0)
    return (
      <EmptyState
        title="Nothing saved in this browser yet"
        description="Proposals, reports and slides you make here are kept in this browser and listed on this page."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink href="/tools/project-docs" size="sm">
              Write a proposal or report
            </ButtonLink>
            <ButtonLink href="/tools/slides" size="sm" variant="secondary">
              Make slides
            </ButtonLink>
          </div>
        }
      />
    );

  const counts: Record<Filter, number> = {
    all: items.length,
    writing: items.filter((item) => inFilter(item, "writing")).length,
    slides: items.filter((item) => inFilter(item, "slides")).length,
  };
  const shown = items.filter((item) => inFilter(item, filter));

  return (
    <div>
      <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
        <TabsList aria-label="Show">
          <Tab value="all">
            All <TabCount>{counts.all}</TabCount>
          </Tab>
          <Tab value="writing">
            Proposals and reports <TabCount>{counts.writing}</TabCount>
          </Tab>
          <Tab value="slides">
            Slides <TabCount>{counts.slides}</TabCount>
          </Tab>
        </TabsList>
      </Tabs>
      {shown.length === 0 ? (
        <EmptyState
          title={filter === "slides" ? "No slides yet" : "No proposals or reports yet"}
          description="They show up here once you start one."
          action={
            <ButtonLink href={filter === "slides" ? "/tools/slides" : "/tools/project-docs"} size="sm">
              {filter === "slides" ? "Make slides" : "Write a proposal or report"}
            </ButtonLink>
          }
        />
      ) : (
        <DataTable
          aria-label="Your documents"
          minWidth={0}
          footer={<RowCount count={shown.length} one="document" many="documents" />}
        >
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="max-sm:hidden">Kind</Th>
              <Th className="max-md:hidden">Details</Th>
              <Th className="text-right">Edited</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => {
              const Icon = item.kind === "slides" ? PresentationChart : FileText;
              const when = edited(item.updatedAt).replace(/^Edited (.)/, (_, first: string) => first.toUpperCase());
              return (
                <ContextMenu key={item.key}>
                  <ContextMenuTrigger asChild>
                    <Tr>
                      <Td>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon size={16} aria-hidden className="shrink-0 text-ink-muted" />
                          <span className="min-w-0">
                            <Link href={item.href} className={`${rowLinkClasses} line-clamp-1`}>
                              {item.name}
                            </Link>
                            {/* On a phone the kind goes under the name, in place of its own column. */}
                            <span className="block text-xs text-ink-muted sm:hidden">{kindLabel[item.kind]}</span>
                          </span>
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap text-ink-soft max-sm:hidden">{kindLabel[item.kind]}</Td>
                      <Td className="truncate text-ink-soft max-md:hidden">{item.detail}</Td>
                      <Td className="text-right whitespace-nowrap text-ink-muted">{when}</Td>
                    </Tr>
                  </ContextMenuTrigger>
                  <ContextMenuContent aria-label={item.name}>
                    <ContextMenuItem icon={<FolderOpen size={14} />} onSelect={() => router.push(item.href)}>
                      Open
                    </ContextMenuItem>
                    <ContextMenuItem
                      icon={<ArrowSquareOut size={14} />}
                      onSelect={() => window.open(item.href, "_blank", "noopener")}
                    >
                      Open in a new tab
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}
