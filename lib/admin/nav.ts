import type { Icon } from "@phosphor-icons/react";
import { Buildings, Chalkboard, SquaresFour, UserCircle } from "@phosphor-icons/react/ssr";

export type AdminNavItem = { href: string; label: string; icon: Icon; exact?: boolean };
export type AdminNavGroup = { label?: string; items: AdminNavItem[] };

export const adminNav: AdminNavGroup[] = [
  { items: [{ href: "/admin", label: "Overview", icon: SquaresFour, exact: true }] },
  {
    label: "Catalog",
    items: [
      { href: "/admin/universities", label: "Universities", icon: Buildings },
      { href: "/admin/classes", label: "School classes", icon: Chalkboard },
    ],
  },
  { label: "Settings", items: [{ href: "/admin/account", label: "Account", icon: UserCircle }] },
];

export function isActive(pathname: string, item: AdminNavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}
