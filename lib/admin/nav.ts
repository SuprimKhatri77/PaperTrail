import type { Icon } from "@phosphor-icons/react";
import {
  BookOpenText,
  Buildings,
  Chalkboard,
  ClockCounterClockwise,
  Files,
  GraduationCap,
  HandWaving,
  Key,
  SquaresFour,
  Tray,
  UploadSimple,
  UserCircle,
} from "@phosphor-icons/react/ssr";

export type AdminNavItem = { href: string; label: string; icon: Icon };
export type AdminNavGroup = { label?: string; items: AdminNavItem[] };

/*
 * The admin sidebar, in the order work happens: upload and review content,
 * then shape the catalog it hangs off (university → program → subject, or
 * school class → subject), then your own account.
 */
export const adminNav: AdminNavGroup[] = [
  { items: [{ href: "/admin", label: "Overview", icon: SquaresFour }] },
  {
    label: "content",
    items: [
      { href: "/admin/resources", label: "Papers and notes", icon: Files },
      { href: "/admin/resources/new", label: "Upload", icon: UploadSimple },
      { href: "/admin/submissions", label: "Submissions", icon: Tray },
      { href: "/admin/requests", label: "Requests", icon: HandWaving },
      { href: "/admin/edits", label: "Agent edits", icon: ClockCounterClockwise },
    ],
  },
  {
    label: "catalog",
    items: [
      { href: "/admin/universities", label: "Universities", icon: Buildings },
      { href: "/admin/programs", label: "Programs", icon: GraduationCap },
      { href: "/admin/subjects", label: "Subjects", icon: BookOpenText },
      { href: "/admin/classes", label: "School classes", icon: Chalkboard },
    ],
  },
  { label: "sales", items: [{ href: "/admin/codes", label: "Codes", icon: Key }] },
  { label: "settings", items: [{ href: "/admin/account", label: "Account", icon: UserCircle }] },
];

/**
 * The nav link for a path: the longest href that is the path or a parent
 * of it, so /admin/resources/new marks Upload, not Papers and notes, and
 * "/admin" only marks Overview on the overview itself.
 */
export function activeHref(pathname: string, items = adminNav.flatMap((group) => group.items)) {
  let best: string | null = null;
  for (const { href } of items) {
    const matches = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
    if (matches && (!best || href.length > best.length)) best = href;
  }
  return best;
}
