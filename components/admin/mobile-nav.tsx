"use client";

import { List, X } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useState } from "react";

import { Logo } from "@/components/logo";
import { AdminNav } from "./admin-nav";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="inline-flex size-7 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
        aria-label="Open menu"
      >
        <List size={16} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/20 backdrop-blur-[2px] animate-fade" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-paper p-3 shadow-float outline-none data-[state=open]:animate-[slide-in_240ms_var(--ease-out)]">
          <div className="flex h-11 items-center justify-between px-2">
            <Logo />
            <Dialog.Close
              className="inline-flex size-9 items-center justify-center rounded-md text-ink-soft hover:bg-sunken hover:text-ink"
              aria-label="Close menu"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          <Dialog.Title className="sr-only">Admin menu</Dialog.Title>
          <div className="mt-4 flex-1 overflow-y-auto">
            <AdminNav onNavigate={() => setOpen(false)} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
