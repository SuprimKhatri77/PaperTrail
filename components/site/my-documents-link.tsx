"use client";

import { FolderOpen } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { KeyLink } from "@/components/landing/key-link";
import { hasSavedDocuments } from "@/lib/project-docs/saved";

/*
 * "My documents" in the site navigation, only in a browser that has saved a proposal, report or presentation: one
 * click to the list of them (/documents) instead of the tool's landing page, its start button and its list.
 */

export const documentsHref = "/documents";

/** Whether this browser has a saved document, checked again on each page (one may have been made since). */
export function useHasDocuments() {
  const pathname = usePathname();
  const [has, setHas] = useState(false);
  useEffect(() => {
    let live = true;
    void hasSavedDocuments().then((answer) => {
      if (live) setHas(answer);
    });
    return () => {
      live = false;
    };
  }, [pathname]);
  return has;
}

/** The nav bar's button, with M as its key. In Suspense: it reads the address, which a prerendered page can't. */
export function MyDocumentsLink({ className }: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <NavButton className={className} />
    </Suspense>
  );
}

function NavButton({ className }: { className?: string }) {
  const has = useHasDocuments();
  if (!has) return null;
  return (
    <KeyLink href={documentsHref} shortcut="m" className={className}>
      <FolderOpen size={15} aria-hidden className="-mr-1 text-ink-muted" />
      My documents
    </KeyLink>
  );
}

/** The phone menu's row, above the page tiles. */
export function MyDocumentsMenuLink() {
  return (
    <Suspense fallback={null}>
      <MenuRow />
    </Suspense>
  );
}

function MenuRow() {
  const has = useHasDocuments();
  if (!has) return null;
  return (
    <Link
      href={documentsHref}
      className="mb-3 flex h-11 items-center gap-2.5 border border-lp-line bg-lp-panel px-3 text-[14px] text-ink transition-colors hover:bg-paper active:bg-paper"
    >
      <FolderOpen size={16} aria-hidden className="text-ink-muted" />
      My documents
    </Link>
  );
}
