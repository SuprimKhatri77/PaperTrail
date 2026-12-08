"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";

const sections: Record<string, string> = {
  resources: "Papers and notes",
  universities: "Universities",
  classes: "School classes",
  programs: "Programs",
  subjects: "Subjects",
  account: "Account",
};

const root: Crumb = { label: "Admin", href: "/admin" };

/** "Admin / Universities / Details", read from the URL (until the page names its crumbs). */
export function adminCrumbs(pathname: string | null): Crumb[] {
  const parts = (pathname ?? "/admin").split("/").filter(Boolean).slice(1);
  if (parts.length === 0) return [root, { label: "Overview" }];
  const crumbs: Crumb[] = [root];
  parts.forEach((part, index) => {
    const href = `/admin/${parts.slice(0, index + 1).join("/")}`;
    const label = index === 0 ? (sections[part] ?? part) : part === "new" ? "New" : "Details";
    crumbs.push(index === parts.length - 1 ? { label } : { label, href });
  });
  // Detail pages of programs and subjects have no list page of their own.
  return crumbs.map((crumb) =>
    crumb.href === "/admin/programs" || crumb.href === "/admin/subjects" ? { label: crumb.label } : crumb,
  );
}

/*
 * A page's own crumbs (with university, program and subject names) usually
 * need its data, which loads inside Suspense below the top bar. The page
 * hands them up with <SetAdminCrumbs>; they count only on the path they
 * were set for, so a stale trail never shows on the next page.
 */
type Named = { pathname: string; items: Crumb[] };
const CrumbsContext = createContext<{ named: Named | null; setNamed: (named: Named | null) => void } | null>(
  null,
);

export function AdminCrumbsProvider({ children }: { children: ReactNode }) {
  const [named, setNamed] = useState<Named | null>(null);
  return <CrumbsContext.Provider value={{ named, setNamed }}>{children}</CrumbsContext.Provider>;
}

/** Names this page's trail in the top bar ("Admin" is added in front). Renders nothing. */
export function SetAdminCrumbs({ items }: { items: Crumb[] }) {
  const pathname = usePathname();
  const setNamed = useContext(CrumbsContext)?.setNamed;
  const key = JSON.stringify(items);
  useEffect(() => {
    if (!setNamed) return;
    setNamed({ pathname, items: JSON.parse(key) as Crumb[] });
    return () => setNamed(null);
  }, [setNamed, pathname, key]);
  return null;
}

export function AdminCrumbs() {
  const pathname = usePathname();
  const named = useContext(CrumbsContext)?.named;
  const items = named && named.pathname === pathname ? [root, ...named.items] : adminCrumbs(pathname);
  return <Breadcrumbs items={items} className="min-w-0 flex-1" compact />;
}

export function AdminCrumbsView({ pathname }: { pathname: string | null }) {
  return <Breadcrumbs items={adminCrumbs(pathname)} className="min-w-0 flex-1" compact />;
}
