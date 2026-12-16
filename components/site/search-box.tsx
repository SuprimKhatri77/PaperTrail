"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { SearchField } from "@/components/ui/search-field";
import { useDebouncedCallback } from "@/lib/use-debounce";
import { cn } from "@/lib/utils";

/**
 * The /search box: results update as you type, once you pause (debounced,
 * so the server searches once per pause, not per keystroke). Enter searches
 * at once, and without JavaScript the form still submits.
 */
export function SearchBox({ q: urlQ }: { q: string }) {
  const router = useRouter();
  const [text, setText] = useState(urlQ);
  const [pending, startTransition] = useTransition();
  // Follow the URL when something else changed it (a link, the back button),
  // not when it catches up with what was typed here.
  const [seen, setSeen] = useState(urlQ);
  const [sent, setSent] = useState(urlQ);
  if (urlQ !== seen) {
    setSeen(urlQ);
    if (urlQ !== sent) {
      setSent(urlQ);
      setText(urlQ);
    }
  }

  function go(value: string) {
    const q = value.trim().slice(0, 100);
    setSent(q);
    startTransition(() =>
      router.replace((q ? `/search?q=${encodeURIComponent(q)}` : "/search") as Route, { scroll: false }),
    );
  }
  const settle = useDebouncedCallback(go, 350);

  return (
    <form
      action="/search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        settle.cancel();
        go(text);
      }}
      className="relative flex items-center gap-2 border-b border-line px-4 py-2.5"
      aria-busy={pending || undefined}
    >
      <SearchField
        name="q"
        value={text}
        onChange={(value) => {
          setText(value);
          settle.run(value);
        }}
        placeholder="Subject, course code or year"
        label="Search papers and notes"
        className="max-w-md"
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left bg-ink transition-[transform,opacity] ease-out",
          pending ? "scale-x-75 opacity-100 duration-[1200ms]" : "scale-x-0 opacity-0 duration-200",
        )}
      />
    </form>
  );
}
