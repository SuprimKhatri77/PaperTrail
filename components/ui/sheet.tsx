"use client";

import { X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Side panel that slides in from the right over the page ("peek"), for
 * looking at one row of a table without leaving it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  actions,
  size = "wide",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons in the panel header, left of the close button. */
  actions?: ReactNode;
  /** "wide" for looking at a row (the default); "narrow" for a short form. */
  size?: "wide" | "narrow";
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/20 data-[state=closed]:animate-scrim-out data-[state=open]:animate-scrim-in dark:bg-black/50" />
        <Dialog.Content
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-line bg-paper shadow-float outline-none data-[state=closed]:animate-drawer-out-right data-[state=open]:animate-drawer-in-right",
            size === "narrow" ? "sm:w-[32rem]" : "max-w-[min(56rem,100vw)] sm:w-[85vw]",
          )}
        >
          {/* On a phone the buttons get a row of their own under the title, so Close always stays in reach. */}
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line py-2 pr-2 pl-4 sm:h-12 sm:flex-nowrap sm:py-0">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="truncate text-sm font-semibold">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="truncate text-xs text-ink-muted">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">Details</Dialog.Description>
              )}
            </div>
            {actions ? (
              <div className="flex shrink-0 items-center gap-1 max-sm:order-last max-sm:-ml-2 max-sm:basis-full max-sm:overflow-x-auto">
                {actions}
              </div>
            ) : null}
            <Dialog.Close
              aria-label="Close"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
            >
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
