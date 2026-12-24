"use client";

import { Trash } from "@phosphor-icons/react";
import { AlertDialog } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";

import { Corners } from "@/components/landing/frame";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/admin/action";
import { useActionMutation } from "@/lib/admin/use-action";

/**
 * Delete button with a confirmation step. The server refuses deletes that
 * would orphan uploads; that message is shown in the dialog.
 */
export function ConfirmDelete({
  action,
  title,
  description,
  label = "Delete",
  compact = false,
  onDeleted,
}: {
  action: () => Promise<ActionResult<unknown>>;
  title: string;
  description: string;
  label?: string;
  /** A small trigger for table rows (the icon alone on phones). */
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const remove = useActionMutation(action, {
    onSuccess: () => {
      setOpen(false);
      toast.success("Deleted");
      onDeleted?.();
    },
  });

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) remove.reset();
      }}
    >
      <AlertDialog.Trigger asChild>
        <Button
          variant="secondary"
          size={compact ? "sm" : undefined}
          className="border-danger/40 text-danger hover:border-danger hover:bg-danger-soft"
        >
          <Trash size={compact ? 14 : 16} aria-hidden />
          {/* A compact trigger is the icon alone on phones. */}
          {compact ? <span className="sr-only sm:not-sr-only">{label}</span> : label}
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            {description}
          </AlertDialog.Description>
          {remove.error ? <Alert className="mt-4">{remove.error.message}</Alert> : null}
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            <Button variant="danger" pending={remove.isPending} onClick={() => remove.mutate(undefined)}>
              {label}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
