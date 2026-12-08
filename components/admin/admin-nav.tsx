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
    <nav aria-label="Admin" className="grid gap-5">
      {adminNav.map((group, index) => (
        <div key={group.label ?? index} className="grid gap-px">
          {group.label ? (
            <p className="flex h-7 items-center px-2 text-xs font-medium text-ink-muted">{group.label}</p>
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
                  "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-100",
                  active ? "bg-sidebar-accent font-medium text-ink" : "text-ink-soft hover:bg-sidebar-accent hover:text-ink",
                )}
              >
                <Icon size={16} weight={active ? "fill" : "regular"} className="shrink-0 text-ink-muted" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
