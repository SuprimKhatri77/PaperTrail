"use client";

import { WhatsappLogo, X } from "@phosphor-icons/react";
import { Popover } from "radix-ui";
import { useState } from "react";

import { contactMessage, payment, whatsappHref } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/**
 * A round WhatsApp button in the bottom-right corner of the public pages. It opens a small card with our WhatsApp
 * (with Copy), a button that starts the chat with a hello already typed, and the email for those without WhatsApp.
 */
export function WhatsappButton({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(payment.whatsapp);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard refused (an old browser, no permission): the text can still be selected by hand.
    }
  }

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Message us on WhatsApp"
        className={cn(
          "fixed right-4 bottom-4 z-40 grid size-12 place-items-center rounded-full bg-[#25D366] text-white shadow-float",
          "transition-transform duration-150 ease-out hover:scale-105 active:scale-95",
          "focus-visible:ring-4 focus-visible:ring-[#25D366]/35 focus-visible:outline-none",
          // Out of the way while the install hint spans the bottom of a phone's screen: the hint's height varies
          // (iPhones get an extra Share line), so lifting the button over it can land it on the hint's close button.
          "max-sm:[body:has([data-install-hint])_&]:hidden print:hidden",
          className,
        )}
      >
        <WhatsappLogo size={26} weight="fill" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className="z-50 w-[min(18rem,calc(100vw-1.5rem))] border border-line bg-surface shadow-float animate-fade"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Message us on WhatsApp</p>
              <p className="mt-0.5 text-xs text-ink-muted">Codes, papers, or anything else.</p>
            </div>
            <Popover.Close aria-label="Close" className="-mr-1 shrink-0 p-1 text-ink-muted hover:text-ink">
              <X size={14} aria-hidden />
            </Popover.Close>
          </div>
          <div className="grid gap-3 px-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[15px] text-ink select-all">{payment.whatsapp}</span>
              <button
                type="button"
                onClick={copy}
                className="text-xs text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <a
              href={whatsappHref(contactMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 items-center justify-center gap-2 bg-[#25D366] text-[14px] font-medium text-white transition-colors hover:bg-[#1fb857]"
            >
              <WhatsappLogo size={18} weight="fill" aria-hidden />
              Open WhatsApp
            </a>
            <p className="text-xs text-ink-muted">
              Or email{" "}
              <a
                href={`mailto:${payment.email}`}
                className="text-ink-soft underline decoration-ink/25 underline-offset-4 hover:text-ink"
              >
                {payment.email}
              </a>
            </p>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
