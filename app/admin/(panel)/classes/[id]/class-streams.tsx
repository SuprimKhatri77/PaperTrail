"use client";

import { ArrowDown, ArrowUp, PencilSimple } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { type FormEvent, startTransition, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { NameAndSlugFields } from "@/components/admin/slug-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DataTable, EmptyState, NumTd, NumTh, Td, Th, Tr } from "@/components/ui/table";
import type { AdminClassStream } from "@/lib/admin/queries";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { createClassStream, deleteClassStream, reorderClassStreams, updateClassStream } from "../actions";

export function ClassStreams({ classId, streams }: { classId: string; streams: AdminClassStream[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  // Shown while a move is saving, so the row doesn't jump back and forth.
  const [pendingOrder, setPendingOrder] = useState<string[] | null>(null);
  const reorder = useActionMutation(reorderClassStreams, {
    // In one transition, so the saved order replaces the optimistic one only once the refresh lands.
    onSuccess: () =>
      startTransition(() => {
        router.refresh();
        setPendingOrder(null);
      }),
    onError: () => setPendingOrder(null),
  });

  const shown = pendingOrder
    ? pendingOrder.map((id) => streams.find((stream) => stream.id === id)).filter((s) => s !== undefined)
    : streams;

  function move(index: number, by: -1 | 1) {
    const ids = shown.map((stream) => stream.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    setPendingOrder(ids);
    reorder.mutate({ classId, ids });
  }

  return (
    <>
      <p className="px-4 pt-3 pb-3 text-[13px] text-ink-muted">
        For classes 11 and 12: Science, Management, … A subject can be in several streams; one in none is common to all
        of them.
      </p>
      {reorder.error ? <Alert className="mx-4 mb-3">{reorder.error.message}</Alert> : null}
      {streams.length === 0 ? (
        <EmptyState title="No streams" description="Classes 8–10 don't need any. Add one below for class 11 or 12." />
      ) : (
        <DataTable minWidth={320}>
          <thead>
            <tr>
              <Th>Stream</Th>
              <NumTh>Subjects</NumTh>
              <Th className="w-px" />
            </tr>
          </thead>
          <tbody>
            {shown.map((stream, index) =>
              editing === stream.id ? (
                <EditRow key={stream.id} stream={stream} onDone={() => setEditing(null)} />
              ) : (
                <Tr key={stream.id}>
                  <Td>
                    <span className="font-medium">{stream.name}</span>{" "}
                    <span className="hidden font-mono text-[11px] text-ink-muted sm:inline">{stream.slug}</span>
                  </Td>
                  <NumTd>{stream.subjectCount}</NumTd>
                  <Td>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${stream.name} up`}
                        disabled={index === 0 || reorder.isPending}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp size={14} aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${stream.name} down`}
                        disabled={index === shown.length - 1 || reorder.isPending}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown size={14} aria-hidden />
                      </Button>
                      {/* Icons only on phones, so the row fits. */}
                      <Button variant="secondary" size="sm" onClick={() => setEditing(stream.id)}>
                        <PencilSimple size={14} aria-hidden className="sm:hidden" />
                        <span className="sr-only sm:not-sr-only">Rename</span>
                      </Button>
                      <ConfirmDelete
                        compact
                        title={`Delete ${stream.name}?`}
                        description={`Its ${stream.subjectCount} ${stream.subjectCount === 1 ? "subject stays" : "subjects stay"} in the class (with their papers and notes); they just leave this stream.`}
                        action={() => deleteClassStream({ id: stream.id })}
                        onDeleted={() => router.refresh()}
                      />
                    </div>
                  </Td>
                </Tr>
              ),
            )}
          </tbody>
        </DataTable>
      )}
      <AddStream classId={classId} />
    </>
  );
}

function EditRow({ stream, onDone }: { stream: AdminClassStream; onDone: () => void }) {
  const router = useRouter();
  const ids = useFieldIds();
  const [name, setName] = useState(stream.name);
  const [slug, setSlug] = useState(stream.slug);
  const update = useActionMutation(updateClassStream, {
    onSuccess: () => {
      toast.success("Changes saved");
      onDone();
      router.refresh();
    },
  });
  const save = () => update.mutate({ id: stream.id, name, slug });

  return (
    <tr
      onKeyDown={(event) => {
        if (event.key === "Escape") onDone();
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          save();
        }
      }}
    >
      <Td colSpan={3} className="h-auto py-3">
        <div className="grid items-start gap-x-6 gap-y-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Name" htmlFor={ids("name")} error={fieldError(update.error, "name")}>
            <Input
              id={ids("name")}
              value={name}
              maxLength={60}
              autoFocus
              aria-invalid={Boolean(fieldError(update.error, "name")) || undefined}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="URL name" htmlFor={ids("slug")} error={fieldError(update.error, "slug")}>
            <Input
              id={ids("slug")}
              value={slug}
              maxLength={80}
              className="font-mono text-sm"
              aria-invalid={Boolean(fieldError(update.error, "slug")) || undefined}
              onChange={(event) => setSlug(event.target.value.toLowerCase())}
            />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" pending={update.isPending} onClick={save}>
              Save
            </Button>
            <Button size="sm" variant="secondary" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </div>
        {formMessage(update.error) ? <Alert className="mt-3">{formMessage(update.error)}</Alert> : null}
      </Td>
    </tr>
  );
}

function AddStream({ classId }: { classId: string }) {
  const router = useRouter();
  // Remounting the fields clears them, including NameAndSlugFields' own state.
  const [formKey, setFormKey] = useState(0);
  const create = useActionMutation(createClassStream, {
    onSuccess: () => {
      setFormKey((key) => key + 1);
      toast.success("Stream added");
      router.refresh();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({ classId, name: String(data.get("name") ?? ""), slug: String(data.get("slug") ?? "") });
  }

  return (
    <form onSubmit={submit} className="border-t border-line px-4 py-5">
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-6 sm:grid-cols-6">
        <NameAndSlugFields
          key={formKey}
          nameLabel="Stream name"
          errors={{ name: fieldError(create.error, "name"), slug: fieldError(create.error, "slug") }}
          className={{ name: "sm:col-span-3", slug: "sm:col-span-3" }}
        />
      </div>
      <Button type="submit" pending={create.isPending} className="mt-5">
        Add stream
      </Button>
      {formMessage(create.error) ? <Alert className="mt-4">{formMessage(create.error)}</Alert> : null}
    </form>
  );
}
