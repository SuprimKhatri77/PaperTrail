import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DataTable, NumTd, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";

export type SubjectListItem = {
  id: string;
  slug: string;
  name: string;
  code: string | null;
  term: number | null;
  paperCount: number;
  noteCount: number;
};

function SubjectRow({
  subject,
  href,
  separateCode,
}: {
  subject: SubjectListItem;
  href: Route;
  separateCode: boolean;
}) {
  return (
    <Tr>
      <Td>
        <Link href={href} className={rowLinkClasses}>
          {subject.name}
        </Link>
        {!separateCode && subject.code ? (
          <span className="ml-2 font-mono text-xs text-ink-muted">{subject.code}</span>
        ) : null}
      </Td>
      {separateCode ? <Td className="font-mono text-xs text-ink-muted">{subject.code ?? "—"}</Td> : null}
      <NumTd>{subject.paperCount}</NumTd>
      <NumTd>{subject.noteCount}</NumTd>
    </Tr>
  );
}

/** Flat table of subjects: Subject | Code | Papers | Notes. */
export function SubjectTable({
  subjects,
  hrefFor,
  empty,
}: {
  subjects: SubjectListItem[];
  hrefFor: (subject: SubjectListItem) => Route;
  /** Shown instead of the table when there are no subjects. */
  empty?: ReactNode;
}) {
  if (subjects.length === 0 && empty) return <>{empty}</>;
  return (
    <DataTable minWidth={480}>
      <thead>
        <tr>
          <Th>Subject</Th>
          <Th>Code</Th>
          <Th className="text-right">Papers</Th>
          <Th className="text-right">Notes</Th>
        </tr>
      </thead>
      <tbody>
        {subjects.map((subject) => (
          <SubjectRow key={subject.id} subject={subject} href={hrefFor(subject)} separateCode />
        ))}
      </tbody>
    </DataTable>
  );
}

export type SubjectGroup = {
  key: string | number;
  /** Group header content (usually a link). */
  label: ReactNode;
  subjects: SubjectListItem[];
};

/** Subjects under group header rows (e.g. one band per semester). */
export function GroupedSubjectTable({
  groups,
  hrefFor,
}: {
  groups: SubjectGroup[];
  hrefFor: (subject: SubjectListItem) => Route;
}) {
  return (
    <DataTable minWidth={480}>
      <thead>
        <tr>
          <Th>Subject</Th>
          <Th className="text-right">Papers</Th>
          <Th className="text-right">Notes</Th>
        </tr>
      </thead>
      {groups.map((group) => (
        <tbody key={group.key}>
          <tr className="bg-sunken/40">
            <td colSpan={3} className="h-8 border-b border-line px-3 text-xs font-medium text-ink-muted">
              {group.label}
            </td>
          </tr>
          {group.subjects.length > 0 ? (
            group.subjects.map((subject) => (
              <SubjectRow key={subject.id} subject={subject} href={hrefFor(subject)} separateCode={false} />
            ))
          ) : (
            <tr>
              <Td colSpan={3} className="text-ink-muted">
                No subjects yet
              </Td>
            </tr>
          )}
        </tbody>
      ))}
    </DataTable>
  );
}

export function SubjectTableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return <TableSkeleton rows={rows} columns={columns} />;
}

/** Kept for the search page, which still imports the old name. */
export const SubjectListSkeleton = SubjectTableSkeleton;
