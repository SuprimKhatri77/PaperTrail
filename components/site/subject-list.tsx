import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ListToolbar } from "@/components/ui/list-toolbar";
import { DataTable, EmptyState, GroupRow, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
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
        {/* On a phone the code sits under the name: its column would squeeze the names. */}
        {subject.code ? (
          <span className="block font-mono text-[11px] text-ink-muted sm:hidden">{subject.code}</span>
        ) : null}
      </Td>
      <Td className="hidden font-mono text-ink-muted sm:table-cell">{subject.code ?? "—"}</Td>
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
        <Th className="hidden w-32 sm:table-cell">Code</Th>
        <NumTh className="w-16 sm:w-24">Papers</NumTh>
        <NumTh className="w-16 sm:w-24">Notes</NumTh>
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
        <DataTable minWidth={320}>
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
  /** Stays in view whichever group is picked, and isn't in the dropdown ("Common to all streams"). */
  pinned?: boolean;
};

/**
 * Subjects under group bands (one per semester, or per stream), with a search
 * box and a group dropdown. Filtered on the server from the URL (?q, ?group);
 * while filtering, empty groups drop out. A subject may sit in several groups
 * (a class's streams); the total counts it once.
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
    .filter((group) => !picked || group.pinned || String(group.key) === picked)
    .map((group) => ({
      ...group,
      subjects: group.subjects.filter((subject) => matchesWords(q, subject.name, subject.code)),
    }))
    .filter((group) => !filtering || group.subjects.length > 0);
  const total = new Set(shown.flatMap((group) => group.subjects.map((subject) => subject.id))).size;
  const filters = groupFilter
    ? [
        {
          key: "group",
          ...groupFilter,
          options: groups
            // An empty group stays listed while it's the one picked (the sidebar links to empty streams).
            .filter((group) => !group.pinned && (group.subjects.length > 0 || String(group.key) === picked))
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
        <DataTable minWidth={320}>
          <Head />
          {shown.map((group) => {
            const papers = group.subjects.reduce((sum, subject) => sum + subject.paperCount, 0);
            const notes = group.subjects.reduce((sum, subject) => sum + subject.noteCount, 0);
            return (
              <tbody key={group.key}>
                <GroupRow colSpan={4}>
                  <span className="flex items-center justify-between gap-4">
                    <span>{group.label}</span>
                    <span className="tabular text-right font-normal text-ink-muted">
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
