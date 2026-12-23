"use client";

import { ArrowClockwise, ArrowRight } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { HoverGlide } from "@/components/ui/hover-glide";
import { Bone } from "@/components/ui/skeletons";
import { formatFileSize } from "@/lib/catalog/resources";
import { site } from "@/lib/site";

type SavedPage = { href: string; title: string; savedAt: number };
type Saved = { papers: SavedPage[]; pages: SavedPage[]; files: number; bytes: number };

/** A paper or note's own page: /class/<class>/<subject>/<slug> or /u/<uni>/<program>/<term>/<subject>/<slug>. */
function isResourcePage(pathname: string) {
  const parts = pathname.split("/").filter(Boolean);
  return (parts[0] === "class" && parts.length === 4) || (parts[0] === "u" && parts.length === 6);
}

/** Every page and file the service worker saved (public/sw.js), newest first. */
async function readSaved(): Promise<Saved> {
  const saved: Saved = { papers: [], pages: [], files: 0, bytes: 0 };
  if (!("caches" in window)) return saved;
  const names = await caches.keys();

  for (const name of names.filter((name) => name.startsWith("hh-pages-"))) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      if (url.origin !== location.origin || url.pathname === "/offline") continue;
      const response = await cache.match(request);
      const raw = decodeURIComponent(response?.headers.get("x-hh-title") ?? "");
      // Titles come HTML-escaped from the page's <title>.
      const title = new DOMParser().parseFromString(raw, "text/html").documentElement.textContent ?? "";
      const page = {
        href: url.pathname + url.search,
        title: title.replace(new RegExp(` · ${site.name}$`), "").trim() || url.pathname,
        savedAt: Number(response?.headers.get("x-hh-saved-at")) || 0,
      };
      (isResourcePage(url.pathname) ? saved.papers : saved.pages).push(page);
    }
  }
  for (const name of names.filter((name) => name.startsWith("hh-files-"))) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      saved.files += 1;
      saved.bytes += Number(response?.headers.get("x-hh-bytes")) || 0;
    }
  }
  saved.papers.sort((a, b) => b.savedAt - a.savedAt);
  saved.pages.sort((a, b) => b.savedAt - a.savedAt);
  return saved;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const steps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

function savedAgo(time: number) {
  if (!time) return "saved";
  const elapsed = Date.now() - time;
  for (const [unit, ms] of steps) {
    if (elapsed >= ms) return `saved ${relative.format(-Math.floor(elapsed / ms), unit)}`;
  }
  return "saved just now";
}

/**
 * The offline page's list of saved pages and papers, with a way to try the
 * network again. Plain links, not next/link: a client navigation needs the
 * network, a full one is answered by the service worker.
 */
export function SavedOffline() {
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    let active = true;
    readSaved()
      .catch((): Saved => ({ papers: [], pages: [], files: 0, bytes: 0 }))
      .then((result) => active && setSaved(result));
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button size="sm" onClick={() => location.reload()}>
          <ArrowClockwise size={14} aria-hidden />
          Try again
        </Button>
        {/* A full load on purpose (see above). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
            Home
          </span>
          <ArrowRight
            size={13}
            aria-hidden
            className="transition-transform duration-200 ease-out group-hover:translate-x-1"
          />
        </a>
      </div>

      <div className="mt-8 border-t border-lp-line pt-6">
        {saved === null ? (
          <div aria-busy className="space-y-3">
            <Bone className="w-32" />
            <Bone className="block h-4 w-4/5" />
            <Bone className="block h-4 w-3/5" />
          </div>
        ) : saved.papers.length === 0 && saved.pages.length === 0 ? (
          <p className="text-[13px] text-ink-muted">
            Nothing saved yet. Pages and papers you open while online are kept on this device for the next time the data
            runs out.
          </p>
        ) : (
          <div className="space-y-6">
            <SavedList title="Papers and notes" items={saved.papers} />
            <SavedList title="Pages" items={saved.pages} />
            {saved.files > 0 ? (
              <p className="tabular font-mono text-[11px] text-ink-muted">
                {saved.files} {saved.files === 1 ? "file" : "files"} saved · {formatFileSize(saved.bytes)}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}

function SavedList({ title, items }: { title: string; items: SavedPage[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 font-mono text-[11px] text-ink-muted">
        {title} · {items.length}
      </h2>
      <HoverGlide items="a" className="-mx-2">
        <ul>
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} className="block px-2 py-2">
                <span className="line-clamp-2 text-[13px] text-ink">{item.title}</span>
                <span className="block truncate font-mono text-[11px] text-ink-muted">{savedAgo(item.savedAt)}</span>
              </a>
            </li>
          ))}
        </ul>
      </HoverGlide>
    </section>
  );
}
