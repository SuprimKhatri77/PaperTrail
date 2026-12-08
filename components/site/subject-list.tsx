import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { DataTable, GroupRow, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { FilterTable } from "@/components/ui/table-filter";

export type SubjectListItem = {
  id: string;
  slug: string;
  name: string;
  code: string | null;
  term: number | null;
  paperCount: number;
  noteCount: number;
};

const noun: [string, string] = ["subject", "subjects"];

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
const placeholder = "Filter by subject name or code";

/** `branch` draws a tree(1)-style connector from the group band above ("last" ends it). */
function SubjectRow({
  subject,
  href,
  branch,
  group,
}: {
  subject: SubjectListItem;
  href: Route;
  branch?: "mid" | "last";
  /** The group's key, for the group filter. */
  group?: string;
}) {
  return (
    <Tr data-search={[subject.name, subject.code].filter(Boolean).join(" ").toLowerCase()} data-f-group={group}>
      <Td className={branch ? `lp-tree-cell lp-tree-cell-${branch}` : undefined}>
        <Link href={href} className={rowLinkClasses}>
          {subject.name}
        </Link>
      </Td>
      <Td className="font-mono text-ink-muted">{subject.code ?? "—"}</Td>
      <NumTd>{subject.paperCount}</NumTd>
      <NumTd>{subject.noteCount}</NumTd>
    </Tr>
  );
}

function Head() {
  return (
    <thead>
      <tr>
        <Th>Subject</Th>
        <Th className="w-32">Code</Th>
        <NumTh className="w-24">Papers</NumTh>
        <NumTh className="w-24">Notes</NumTh>
      </tr>
    </thead>
  );
}

/** Subjects with a filter toolbar: Subject | Code | Papers | Notes. */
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
    <FilterTable total={subjects.length} noun={noun} placeholder={placeholder}>
      <DataTable minWidth={480}>
        <Head />
        <tbody>
          {subjects.map((subject) => (
            <SubjectRow key={subject.id} subject={subject} href={hrefFor(subject)} />
          ))}
        </tbody>
      </DataTable>
    </FilterTable>
  );
}

export type SubjectGroup = {
  key: string | number;
  /** Group header content (usually a link). */
  label: ReactNode;
  /** Plain name of the group ("Semester 2"), for the group filter. */
  name: string;
  subjects: SubjectListItem[];
};

/** Subjects under group bands (one per semester), with a filter toolbar. */
export function GroupedSubjectTable({
  groups,
  hrefFor,
  groupFilter,
}: {
  groups: SubjectGroup[];
  hrefFor: (subject: SubjectListItem) => Route;
  /** A dropdown that narrows the table to one group ("Semester"). */
  groupFilter?: { label: string; allLabel: string };
}) {
  const total = groups.reduce((sum, group) => sum + group.subjects.length, 0);
  const filters = groupFilter
    ? [
        {
          key: "group",
          ...groupFilter,
          options: groups
            .filter((group) => group.subjects.length > 0)
            .map((group) => ({ value: String(group.key), label: group.name })),
        },
      ]
    : [];
  return (
    <FilterTable total={total} noun={noun} placeholder={placeholder} filters={filters}>
      <DataTable minWidth={480}>
        <Head />
        {groups.map((group) => {
          const papers = group.subjects.reduce((sum, subject) => sum + subject.paperCount, 0);
          const notes = group.subjects.reduce((sum, subject) => sum + subject.noteCount, 0);
          return (
            <tbody key={group.key}>
              <GroupRow colSpan={4}>
                <span className="flex items-center justify-between gap-4">
                  <span>{group.label}</span>
                  <span className="tabular font-normal text-ink-faint">
                    {group.subjects.length === 0
                      ? "No subjects yet"
                      : `${plural(group.subjects.length, "subject", "subjects")} · ${plural(papers, "paper", "papers")} · ${plural(notes, "note", "notes")}`}
                  </span>
                </span>
              </GroupRow>
              {group.subjects.map((subject, index) => (
                <SubjectRow
                  key={subject.id}
                  subject={subject}
                  href={hrefFor(subject)}
                  branch={index === group.subjects.length - 1 ? "last" : "mid"}
                  group={String(group.key)}
                />
              ))}
            </tbody>
          );
        })}
      </DataTable>
    </FilterTable>
  );
}

export function SubjectTableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return <TableSkeleton rows={rows} columns={columns} />;
}
