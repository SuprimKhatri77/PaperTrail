"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ActiveMarker } from "@/components/ui/active-marker";
import { HoverGlide } from "@/components/ui/hover-glide";
import { activeHref, adminNav } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

/** The admin sidebar links with the current page marked. Reads the URL, so render it inside Suspense. */
export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  return <AdminNavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

/**
 * Grouped links, as in the public sidebar: mono group labels, the gliding
 * hover highlight and a current-page marker that slides between links.
 * With no pathname (prerendered shell) nothing is marked.
 */
export function AdminNavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  const active = pathname ? activeHref(pathname) : null;
  return (
    <nav aria-label="Admin">
      <HoverGlide items="a[href]">
        <ActiveMarker selector='a[aria-current="page"]' />
        <div className="grid gap-5">
          {adminNav.map((group, index) => (
            <div key={group.label ?? index}>
              {group.label ? (
                <p className="flex h-7 items-center px-2 font-mono text-[11px] text-ink-muted">{group.label}</p>
              ) : null}
              <ul className="grid grid-cols-1 gap-px">
                {group.items.map((item) => {
                  const current = item.href === active;
                  const Icon = item.icon;
                  return (
                    <li key={item.href} className="flex min-w-0">
                      <Link
                        href={item.href as Route}
                        onClick={onNavigate}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "flex h-8 min-w-0 flex-1 items-center gap-2 px-2 text-[13px] transition-colors duration-100",
                          current ? "font-medium text-ink" : "text-ink-soft hover:text-ink",
                        )}
                      >
                        <Icon
                          size={16}
                          weight={current ? "fill" : "regular"}
                          className="shrink-0 text-ink-muted"
                          aria-hidden
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </HoverGlide>
    </nav>
  );
}
