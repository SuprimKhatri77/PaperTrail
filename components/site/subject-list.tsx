import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ListToolbar } from "@/components/ui/list-toolbar";
import { DataTable, EmptyState, GroupRow, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { matchesWords, param, type SearchParams } from "@/lib/list-params";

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
const placeholder = "Search by subject name or code";

function NoMatch() {
  return <EmptyState title="No subjects match" description="Try fewer words, or another filter." />;
}

/** `branch` draws a tree(1)-style connector from the group band above ("last" ends it). */
function SubjectRow({ subject, href, branch }: { subject: SubjectListItem; href: Route; branch?: "mid" | "last" }) {
  return (
    <Tr>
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

/**
 * Subjects with a search toolbar: Subject | Code | Papers | Notes. The list
 * (one class or one semester, so short) is filtered on the server from the
 * URL's ?q; the toolbar only writes the URL.
 */
export function SubjectTable({
  subjects,
  params,
  hrefFor,
  empty,
}: {
  subjects: SubjectListItem[];
  params: SearchParams;
  hrefFor: (subject: SubjectListItem) => Route;
  /** Shown instead of the table when there are no subjects at all. */
  empty?: ReactNode;
}) {
  if (subjects.length === 0 && empty) return <>{empty}</>;
  const q = param(params, "q");
  const shown = subjects.filter((subject) => matchesWords(q, subject.name, subject.code));
  return (
    <>
      <ListToolbar params={params} total={shown.length} noun={noun} placeholder={placeholder} />
      {shown.length === 0 ? (
        <NoMatch />
      ) : (
        <DataTable minWidth={480}>
          <Head />
          <tbody>
            {shown.map((subject) => (
              <SubjectRow key={subject.id} subject={subject} href={hrefFor(subject)} />
            ))}
          </tbody>
        </DataTable>
      )}
    </>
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

/**
 * Subjects under group bands (one per semester), with a search box and a
 * group dropdown. Filtered on the server from the URL (?q, ?group); while
 * filtering, empty groups drop out.
 */
export function GroupedSubjectTable({
  groups,
  params,
  hrefFor,
  groupFilter,
}: {
  groups: SubjectGroup[];
  params: SearchParams;
  hrefFor: (subject: SubjectListItem) => Route;
  /** A dropdown that narrows the table to one group ("Semester"). */
  groupFilter?: { label: string; allLabel: string };
}) {
  const q = param(params, "q");
  const picked = groupFilter ? param(params, "group") : "";
  const filtering = Boolean(q || picked);
  const shown = groups
    .filter((group) => !picked || String(group.key) === picked)
    .map((group) => ({ ...group, subjects: group.subjects.filter((subject) => matchesWords(q, subject.name, subject.code)) }))
    .filter((group) => !filtering || group.subjects.length > 0);
  const total = shown.reduce((sum, group) => sum + group.subjects.length, 0);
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
    <>
      <ListToolbar params={params} total={total} noun={noun} placeholder={placeholder} filters={filters} />
      {shown.length === 0 ? (
        <NoMatch />
      ) : (
        <DataTable minWidth={480}>
          <Head />
          {shown.map((group) => {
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
                  />
                ))}
              </tbody>
            );
          })}
        </DataTable>
      )}
    </>
  );
}

export function SubjectTableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return <TableSkeleton rows={rows} columns={columns} />;
}
