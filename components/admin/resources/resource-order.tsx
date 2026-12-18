"use client";

import { DotsSixVertical } from "@phosphor-icons/react";
import { MotionConfig, Reorder, useDragControls } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { resetResourceOrder, reorderResources } from "@/app/admin/(panel)/resources/actions";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { ResourceOrderRow } from "@/lib/admin/resource-queries";
import { useActionMutation } from "@/lib/admin/use-action";
import type { ResourceKind } from "@/lib/db/schema";
import { yearsLabel } from "@/lib/catalog/years";

/*
 * A subject's papers, notes and syllabi in their order on the site, one list
 * per kind. Drag a row by its handle (mouse or touch), or focus it and use
 * the keyboard: Space picks it up, the arrows move it, Space drops it and
 * Escape puts it back. The order saves on drop.
 */

const lists: { kind: ResourceKind; title: string }[] = [
  { kind: "question_paper", title: "Question papers" },
  { kind: "note", title: "Notes" },
  { kind: "syllabus", title: "Syllabus" },
];

export function ResourceOrder({
  subjectId,
  rows,
}: {
  subjectId: string;
  rows: Record<ResourceKind, ResourceOrderRow[]>;
}) {
  const hintId = useId();
  return (
    <MotionConfig reducedMotion="user">
      <p
        id={hintId}
        className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-line px-4 py-2 text-xs text-ink-muted"
      >
        Drag a row by
        <DotsSixVertical size={14} aria-hidden className="text-ink-soft" />
        <span className="sr-only">its handle</span>
        or focus it: <Kbd>Space</Kbd> picks it up, <Kbd>↑</Kbd> <Kbd>↓</Kbd> move it, <Kbd>Space</Kbd> drops it,
        <Kbd>Esc</Kbd> cancels. Saved as you drop.
      </p>
      {lists.map(({ kind, title }) =>
        rows[kind].length ? (
          <OrderList key={kind} subjectId={subjectId} kind={kind} title={title} rows={rows[kind]} hintId={hintId} />
        ) : null,
      )}
    </MotionConfig>
  );
}

const idsOf = (rows: ResourceOrderRow[]) => rows.map((row) => row.id);
const keyOf = (rows: ResourceOrderRow[]) => rows.map((row) => `${row.id}:${row.status}:${row.title}`).join("|");

function OrderList({
  subjectId,
  kind,
  title,
  rows,
  hintId,
}: {
  subjectId: string;
  kind: ResourceKind;
  title: string;
  rows: ResourceOrderRow[];
  hintId: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(rows);
  const [dragging, setDragging] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const headingId = useId();

  // The order last sent to the server, so a drop in the same place (or an
  // Escape that restores the order) doesn't save again.
  const sent = useRef(idsOf(rows).join());
  // The order the server has confirmed; anything else on screen is still saving.
  const [confirmed, setConfirmed] = useState(() => idsOf(rows).join());
  const save = useActionMutation(reorderResources, {
    onSuccess: (_, { ids }) => setConfirmed(ids.join()),
    onError: (error) => {
      toast.error(error.message);
      sent.current = idsOf(rows).join();
      setConfirmed(idsOf(rows).join());
      setItems(rows);
      router.refresh();
    },
  });
  // Server actions run one at a time, in order, so a newer order always lands last.
  function send(ids: string[]) {
    if (ids.join() === sent.current) return;
    sent.current = ids.join();
    save.mutate({ subjectId, kind, ids });
  }

  const reset = useActionMutation(resetResourceOrder, {
    onSuccess: ({ ids }) => {
      const previous = items;
      sent.current = ids.join();
      setConfirmed(ids.join());
      setItems((current) => ids.flatMap((id) => current.filter((item) => item.id === id)));
      toast("Back to the default order", {
        action: {
          label: "Undo",
          onClick: () => {
            setItems(previous);
            send(idsOf(previous));
          },
        },
      });
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = save.isPending || reset.isPending;

  // The server's list after a save, an upload or an edit elsewhere. Not while
  // a drag, a save or a move waiting to be saved is under way: that would
  // snap rows back and lose the move.
  const unsaved = idsOf(items).join() !== confirmed;
  const [synced, setSynced] = useState(() => keyOf(rows));
  if (keyOf(rows) !== synced && !dragging && !busy && !unsaved) {
    setSynced(keyOf(rows));
    setItems(rows);
    setConfirmed(idsOf(rows).join());
  }
  useEffect(() => {
    sent.current = idsOf(rows).join();
    // Only when the list above was taken from the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synced]);

  // Saves once the order settles: on drop for a drag, shortly after the last
  // key for the keyboard (a grabbed row moves one step per key).
  const latest = useRef(items);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    latest.current = items;
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  function commit() {
    clearTimeout(timer.current);
    send(idsOf(latest.current));
  }

  function onReorder(next: ResourceOrderRow[], moved: ResourceOrderRow) {
    setItems(next);
    setAnnouncement(`${moved.title}: ${next.indexOf(moved) + 1} of ${next.length}`);
    if (!dragging) {
      clearTimeout(timer.current);
      timer.current = setTimeout(commit, 800);
    }
  }

  const status = dragging ? "" : unsaved || busy ? "Saving…" : save.isSuccess || reset.isSuccess ? "Saved" : "";

  return (
    <section aria-labelledby={headingId}>
      <div className="flex h-10 items-center gap-3 border-b border-line bg-surface px-4">
        <h3 id={headingId} className="flex min-w-0 flex-1 items-baseline gap-2 text-xs font-medium text-ink">
          {title}
          <span className="tabular font-mono text-[11px] font-normal text-ink-muted">{items.length}</span>
        </h3>
        <span role="status" className="text-xs text-ink-muted">
          {status}
        </span>
        {items.length > 1 ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => reset.mutate({ subjectId, kind })}
            title={kind === "note" ? "Whole subject first, then by unit" : "Newest year first"}
          >
            Default order
          </Button>
        ) : null}
      </div>
      <Reorder.Group
        as="ol"
        axis="y"
        values={items}
        onReorder={onReorder}
        aria-labelledby={headingId}
        aria-describedby={hintId}
        className="relative"
      >
        {items.map((item, index) => (
          <OrderRow
            key={item.id}
            item={item}
            index={index}
            onDragStart={() => setDragging(true)}
            onDragEnd={() => {
              setDragging(false);
              commit();
            }}
          />
        ))}
      </Reorder.Group>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}

function OrderRow({
  item,
  index,
  onDragStart,
  onDragEnd,
}: {
  item: ResourceOrderRow;
  index: number;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const controls = useDragControls();
  const router = useRouter();
  const href = `/admin/resources/${item.id}` as Route;
  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) router.push(href);
      }}
      whileDrag={{ boxShadow: "0 10px 30px -12px rgb(0 0 0 / 0.35)" }}
      data-draft={item.status === "draft" || undefined}
      className="relative flex h-11 items-center gap-2 border-b border-line bg-paper pr-4 pl-1.5 outline-none select-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-inset"
    >
      <span
        aria-hidden
        title="Drag to reorder"
        onPointerDown={(event) => controls.start(event)}
        className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-ink-muted hover:bg-sunken hover:text-ink active:cursor-grabbing"
      >
        <DotsSixVertical size={16} weight="bold" />
      </span>
      <span className="tabular w-6 shrink-0 font-mono text-[11px] text-ink-muted">{index + 1}</span>
      <Link
        href={href}
        tabIndex={-1}
        draggable={false}
        className="min-w-0 truncate text-[13px] text-ink underline-offset-4 hover:underline"
      >
        {item.title}
      </Link>
      <span className="ml-auto flex shrink-0 items-center gap-3 text-xs text-ink-muted">
        {item.status === "draft" ? <span>Draft</span> : null}
        <span className="hidden sm:inline">{rowMeta(item)}</span>
      </span>
    </Reorder.Item>
  );
}

/** Year, exam or unit, leaving out what the title already says ("2024 Fall regular" needs nothing). */
function rowMeta(item: ResourceOrderRow) {
  const parts =
    item.kind === "note"
      ? [item.unitNumber ? `Unit ${item.unitNumber}` : "Whole subject"]
      : [yearsLabel(item) || "Year not given", item.examLabel];
  const title = item.title.toLowerCase();
  return parts.filter((part): part is string => Boolean(part) && !title.includes(part!.toLowerCase())).join(" · ");
}
