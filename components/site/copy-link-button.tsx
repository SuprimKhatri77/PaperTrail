"use client";

import { Check, LinkSimple } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** Copies the current page address; says "Copied" for a moment. */
export function CopyLinkButton({ compact = false }: { compact?: boolean } = {}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      // Clipboard can be blocked; nothing useful to show.
    }
  }

  return (
    <Button variant="secondary" size="sm" onClick={copy} className={compact ? "max-sm:w-7 max-sm:px-0" : undefined}>
      {copied ? <Check size={16} aria-hidden /> : <LinkSimple size={16} aria-hidden />}
      <span aria-live="polite" className={compact ? "max-sm:sr-only" : undefined}>
        {copied ? "Copied" : "Copy link"}
      </span>
    </Button>
  );
}
