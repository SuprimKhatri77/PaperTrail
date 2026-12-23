import Link from "next/link";

import { ListEmpty, shortDate, subjectPlaceLabel } from "@/components/admin/list";
import type { ColumnSkeleton } from "@/components/admin/skeletons";
import type { ListFilter } from "@/components/ui/list-toolbar";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import type { AdminSubmissionRow } from "@/lib/admin/submission-queries";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { oneOf, pageParam, param, type SearchParams } from "@/lib/list-params";

export const submissionFilters: ListFilter[] = [
  {
    key: "kind",
    label: "Type",
    allLabel: "All types",
    options: [
      { value: "question_paper", label: "Question papers" },
      { value: "note", label: "Notes" },
    ],
  },
];

export function readSubmissionListParams(params: SearchParams) {
  return {
    q: param(params, "q"),
    kind: oneOf(["question_paper", "note"] as const, param(params, "kind")),
    page: pageParam(params),
  };
}

/** The table's columns, for its loading state (TableSkeleton). */
export function submissionListColumns(): ColumnSkeleton[] {
  return [
    { label: "Subject", bar: "w-36" },
    { label: "Where", bar: "w-44" },
    { label: "Type", bar: "w-20" },
    { label: "Year", bar: "w-12" },
    { label: "From", bar: "w-28" },
    { label: "Files", num: true, bar: "w-4" },
    { label: "Sent", num: true, bar: "w-20" },
  ];
}

/** "2024 · Fall regular", "2023" or "—". */
export function submissionYearLabel(row: { year: number | null; examLabel: string | null }) {
  return [row.year, row.examLabel].filter(Boolean).join(" · ") || "—";
}

/** The sender as the admin sees them: name, else email, else anonymous. */
export function senderLabel(row: { submitterName: string | null; submitterEmail: string | null }) {
  return row.submitterName ?? row.submitterEmail ?? "Anonymous";
}

/** One page of the review queue as a table. */
export function SubmissionList({
  rows,
  pathname,
  filtered,
}: {
  rows: AdminSubmissionRow[];
  pathname: string;
  filtered: boolean;
}) {
  if (rows.length === 0) {
    return (
      <ListEmpty
        filtered={filtered}
        pathname={pathname}
        noun="submissions"
        title="Inbox zero"
        description="When a student sends in a paper or notes from a subject page, it waits here for you."
      />
    );
  }
  return (
    <DataTable minWidth={820}>
      <thead>
        <tr>
          <Th>Subject</Th>
          <Th>Where</Th>
          <Th>Type</Th>
          <Th>Year</Th>
          <Th>From</Th>
          <NumTh>Files</NumTh>
          <NumTh>Sent</NumTh>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.id}>
            <Td className="max-w-64 truncate">
              <Link href={`/admin/submissions/${row.id}`} className={rowLinkClasses}>
                {row.subject.name}
              </Link>
            </Td>
            <Td className="max-w-64 truncate text-ink-soft">{subjectPlaceLabel(row)}</Td>
            <Td className="text-ink-soft">{resourceKindLabel[row.kind]}</Td>
            <Td className="tabular font-mono text-[12px] whitespace-nowrap text-ink-soft">
              {submissionYearLabel(row)}
            </Td>
            <Td className={row.submitterName || row.submitterEmail ? "max-w-48 truncate" : "text-ink-muted"}>
              {senderLabel(row)}
            </Td>
            <NumTd>{row.fileCount}</NumTd>
            <NumTd className="whitespace-nowrap">{shortDate(row.createdAt)}</NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
