"use client";

import { usePathname } from "next/navigation";

import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";

const sections: Record<string, string> = {
  resources: "Papers and notes",
  universities: "Universities",
  classes: "School classes",
  programs: "Programs",
  subjects: "Subjects",
  account: "Account",
};

/** "Admin / Universities / Details", read from the URL. */
export function adminCrumbs(pathname: string | null): Crumb[] {
  const parts = (pathname ?? "/admin").split("/").filter(Boolean).slice(1);
  if (parts.length === 0) return [{ label: "Admin", href: "/admin" }, { label: "Overview" }];
  const crumbs: Crumb[] = [{ label: "Admin", href: "/admin" }];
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

export function AdminCrumbs() {
  return <AdminCrumbsView pathname={usePathname()} />;
}

export function AdminCrumbsView({ pathname }: { pathname: string | null }) {
  return <Breadcrumbs items={adminCrumbs(pathname)} className="min-w-0 flex-1" compact />;
}
