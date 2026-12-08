import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/ui/table";
import { resourceContextLabel } from "@/lib/admin/format";

/**
 * The empty state of a server-paginated list: "nothing yet" with the first
 * step to take, or, when a search or filter hid everything, a way back.
 */
export function ListEmpty({
  filtered,
  pathname,
  noun,
  title,
  description,
  action,
}: {
  filtered: boolean;
  pathname: string;
  /** "universities" */
  noun: string;
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  if (filtered) {
    return (
      <EmptyState
        title={`No ${noun} match`}
        description="Try fewer words, or another filter."
        action={
          <Link
            href={pathname as Route}
            className="text-[13px] text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink"
          >
            Clear search and filters
          </Link>
        }
      />
    );
  }
  return <EmptyState title={title} description={description} action={action} />;
}

const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "8 Dec 2026", for updated-at columns. */
export function shortDate(date: Date | string) {
  return day.format(new Date(date));
}

/** "PU · BCA · Semester 1" (without the subject) or "Class 10", for a subject row. */
export function subjectPlaceLabel(row: Parameters<typeof resourceContextLabel>[0]) {
  return resourceContextLabel({ ...row, subject: { ...row.subject, name: "" } }).replace(/ · $/, "") || "—";
}
