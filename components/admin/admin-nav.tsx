"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { adminNav, isActive } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

/** Highlights the current page. Reads the URL, so render it inside Suspense. */
export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  return <AdminNavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

/** The nav links; with no pathname (prerendered shell) nothing is highlighted. */
export function AdminNavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string | null;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin" className="grid gap-6">
      {adminNav.map((group, index) => (
        <div key={group.label ?? index} className="grid gap-0.5">
          {group.label ? (
            <p className="px-2.5 pb-2 text-xs font-medium text-ink-muted">{group.label}</p>
          ) : null}
          {group.items.map((item) => {
            const active = pathname ? isActive(pathname, item) : false;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href as Route}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-150",
                  active
                    ? "bg-surface-raised font-medium text-ink shadow-sm ring-1 ring-line"
                    : "text-ink-soft hover:bg-sunken hover:text-ink",
                )}
              >
                <Icon size={17} weight={active ? "fill" : "regular"} className={active ? "text-ink" : "text-ink-muted"} aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
