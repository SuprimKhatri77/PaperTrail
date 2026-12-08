"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

function typing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Admin-wide keys, unless you're typing in a field:
 *   U  upload a paper or note (the keycap on the Upload buttons)
 *   /  jump to the page's search box
 */
export function AdminShortcuts() {
  const router = useRouter();
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || typing(event.target)) return;
      if (event.key === "u" || event.key === "U") {
        event.preventDefault();
        router.push("/admin/resources/new");
      } else if (event.key === "/") {
        const search = document.querySelector<HTMLInputElement>('main input[type="search"]');
        if (!search) return;
        event.preventDefault();
        search.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [router]);
  return null;
}
